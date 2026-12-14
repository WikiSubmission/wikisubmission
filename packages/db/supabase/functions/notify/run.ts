// The notify worker, always on with no port (docs/Features/notifications.md): every second it
// sends what is due, batch after batch until nothing is, so a test arrives at once and a minute
// many devices share goes out inside its window; every minute it plans the devices whose inputs
// changed; every hour it prunes. Each pass that did something, or failed, is a row in
// notification_runs, which the Developer dashboard reads; each minute it says it is alive in
// notification_worker, so a quiet worker is told from a stopped one. The day's words come from
// quran_days, read once a minute. A sender is built only from the keys that
// are set, so the worker runs before every platform is; NOTIFY_DRY_RUN=disposable logs instead of
// sending, on a queue it may use up (`dryRun`).

import type { DeviceKind } from "../_shared/contract/index.ts";
import { connect, type Db, retrying, within } from "../_shared/db.ts";
import { env } from "../_shared/env.ts";
import { apnsSender } from "./apns.ts";
import { fcmSender } from "./fcm.ts";
import { prune } from "./janitor.ts";
import { brandFor, mailPass, senderOf } from "./mail.ts";
import type { DayWords } from "./plan.ts";
import type { Sender } from "./send.ts";
import type { SesConfig } from "./ses.ts";
import { webPushSender } from "./webpush.ts";
import { deliverPass, planPass, type Tally, tally } from "./worker.ts";

/**
 * Email through Amazon SES, once its four settings are set, under SES_CONFIGURATION_SET when that
 * is set too; a dry run logs instead. The links in an email go to WEB_URL, the site's address.
 */
function mailer() {
  const keyId = env("AWS_ACCESS_KEY_ID", "optional");
  const secret = env("AWS_SECRET_ACCESS_KEY", "optional");
  const region = env("AWS_REGION", "optional");
  const from = env("NOTIFY_EMAIL_FROM", "optional");
  if (!keyId || !secret || !region || !from) return null;
  const configurationSet = env("SES_CONFIGURATION_SET", "optional");
  const config: SesConfig = {
    accessKeyId: keyId,
    secretAccessKey: secret,
    region,
    from: senderOf(from),
    ...(configurationSet ? { configurationSet } : {}),
  };
  const brand = brandFor(env("WEB_URL", "optional"));
  if (!dryRun()) return { config, brand };
  return {
    config,
    brand,
    send: (email: { to: string; subject: string }) => {
      console.log(JSON.stringify({ message: `notify: would email ${email.subject}` }));
      return Promise.resolve({ kind: "sent" as const, id: "dry-run" });
    },
  };
}

/**
 * Whether this is a dry run, which logs what it would send. A dry run still claims, finishes and
 * prunes, marking every delivery sent, so on a queue meant for delivery it would retire real work:
 * it runs only where NOTIFY_DRY_RUN says the queue is disposable (the local stack's, from
 * `pnpm db notify:serve`). Any other value is refused at start rather than read as either.
 */
function dryRun(): boolean {
  const value = env("NOTIFY_DRY_RUN", "optional") ?? "";
  if (value === "" || value === "disposable") return value === "disposable";
  throw new Error(
    `NOTIFY_DRY_RUN is "${value}": a dry run marks every delivery sent, so it runs only on a disposable queue, as NOTIFY_DRY_RUN=disposable`,
  );
}

function senders(): Partial<Record<DeviceKind, Sender>> {
  if (dryRun()) {
    const log: Sender = {
      send(target, payload) {
        console.log(
          JSON.stringify({ message: `notify: would send ${payload.key}`, kind: target.kind }),
        );
        return Promise.resolve({ kind: "sent" });
      },
    };
    return { apns: log, fcm: log, web: log };
  }
  const out: Partial<Record<DeviceKind, Sender>> = {};
  const team = env("APNS_TEAM_ID", "optional");
  const keyId = env("APNS_KEY_ID", "optional");
  const p8 = env("APNS_PRIVATE_KEY", "optional");
  const bundle = env("APNS_BUNDLE_ID", "optional");
  if (team && keyId && p8 && bundle)
    out.apns = apnsSender({
      teamId: team,
      keyId,
      privateKey: p8.replaceAll("\\n", "\n"),
      bundleId: bundle,
    });
  const project = env("FCM_PROJECT_ID", "optional");
  const clientEmail = env("FCM_CLIENT_EMAIL", "optional");
  const fcmKey = env("FCM_PRIVATE_KEY", "optional");
  if (project && clientEmail && fcmKey)
    out.fcm = fcmSender({
      projectId: project,
      clientEmail,
      privateKey: fcmKey.replaceAll("\\n", "\n"),
    });
  const pub = env("WEB_PUSH_PUBLIC_KEY", "optional");
  const priv = env("WEB_PUSH_PRIVATE_KEY", "optional");
  const subject = env("WEB_PUSH_SUBJECT", "optional");
  if (pub && priv && subject)
    out.web = webPushSender({ publicKey: pub, privateKey: priv, subject });
  return out;
}

async function record(db: ReturnType<typeof connect>, startedAt: Date, t: Tally) {
  const busy = t.planned + t.sent + t.retried + t.missed + t.failed + t.disabled;
  if (!busy && !t.errors.length) return;
  console.log(JSON.stringify({ message: `notify: sent ${t.sent}, planned ${t.planned}`, ...t }));
  const { error } = await db.from("notification_runs").insert({
    started_at: startedAt.toISOString(),
    ok: !t.errors.length,
    planned: t.planned,
    sent: t.sent,
    retried: t.retried,
    missed: t.missed,
    failed: t.failed,
    disabled: t.disabled,
    error: t.errors.length ? t.errors.slice(0, 5).join("; ") : null,
  });
  if (error) console.warn(`notify: the pass was not recorded: ${error.message}`);
}

/** One loop's last start, success and failure, with the failure's words, as the heartbeat reports them. */
export interface LoopState {
  started_at: string | null;
  succeeded_at: string | null;
  failed_at: string | null;
  error: string | null;
}

/** Each loop's state since the worker started, reported with every heartbeat. */
const loops: Record<string, LoopState> = {};

/** Marks a loop's pass as begun, or as ended, well or with the first of its errors. */
export function noteLoop(
  states: Record<string, LoopState>,
  name: string,
  at: Date,
  ended?: { errors: string[] },
) {
  const state = states[name] ?? {
    started_at: null,
    succeeded_at: null,
    failed_at: null,
    error: null,
  };
  states[name] = state;
  if (!ended) {
    state.started_at = at.toISOString();
    return;
  }
  if (ended.errors.length) {
    state.failed_at = at.toISOString();
    state.error = (ended.errors[0] ?? "").slice(0, 300);
  } else {
    state.succeeded_at = at.toISOString();
  }
}

/** The worker's own row: alive now, since when, what it can send to, and how each loop is doing. */
async function heartbeat(
  db: ReturnType<typeof connect>,
  startedAt: Date,
  senders: string[],
  dryRun: boolean,
) {
  const { error } = await db.from("notification_worker").upsert({
    id: "notify",
    started_at: startedAt.toISOString(),
    seen_at: new Date().toISOString(),
    senders,
    dry_run: dryRun,
    loops: JSON.parse(JSON.stringify(loops)),
  });
  if (error) console.warn(`notify: the heartbeat was not recorded: ${error.message}`);
}

/**
 * The day's words from yesterday to two days on (quran_days, written ahead by ai:write today),
 * each with its verse's English: every zone's today and tomorrow fall in that span. Read once a
 * minute; a failed read keeps the last good one, so a database hiccup sends no less.
 */
let daysRead: { at: number; words: DayWords[] } = { at: 0, words: [] };
async function days(db: Db, now: Date): Promise<DayWords[]> {
  if (now.getTime() - daysRead.at < 60_000) return daysRead.words;
  const from = new Date(now.getTime() - 86400_000).toISOString().slice(0, 10);
  const to = new Date(now.getTime() + 2 * 86400_000).toISOString().slice(0, 10);
  const { data, error } = await db
    .from("quran_days")
    .select("date, theme, verse_id, quran_verses!quran_days_verse_id_fkey(english)")
    .gte("date", from)
    .lte("date", to)
    .order("date");
  if (error) {
    console.warn(`notify: the day's words were not read: ${error.message}`);
    return daysRead.words;
  }
  const words = (data ?? []).flatMap((d) => {
    const verse = d.quran_verses as { english?: string } | null;
    return verse?.english
      ? [
          {
            date: d.date,
            theme: d.theme,
            verseKey: d.verse_id,
            verseText: verse.english,
          },
        ]
      : [];
  });
  daysRead = { at: now.getTime(), words };
  return words;
}

/** How long one deliver pass keeps claiming before it records what it did and starts another. */
const DELIVER_PASS_MS = 20_000;

if (import.meta.main) {
  const url = env("SUPABASE_URL", "optional");
  const key = env("SUPABASE_SERVICE_ROLE_KEY", "optional");
  if (!url || !key) {
    console.error("notify: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
    Deno.exit(64);
  }
  // Every call ends within 30 seconds, so a half-open connection fails the pass rather than
  // hanging it, and the next pass starts on time.
  try {
    dryRun();
  } catch (error) {
    console.error(`notify: ${error instanceof Error ? error.message : String(error)}`);
    Deno.exit(64);
  }
  const db = connect(url, key, within(retrying(), 30_000));
  const send = senders();
  const mail = mailer();
  console.log(
    JSON.stringify({
      message: "notify: started",
      senders: Object.keys(send),
      email: Boolean(mail),
    }),
  );
  let stopping = false;
  Deno.addSignalListener("SIGTERM", () => {
    stopping = true;
  });
  const bootedAt = new Date();
  const logging = dryRun();
  async function repeat(
    name: string,
    interval: number,
    work: (started: Date, t: Tally) => Promise<void>,
  ) {
    while (!stopping) {
      const started = new Date();
      const t = tally();
      if (name !== "heartbeat") noteLoop(loops, name, started);
      try {
        await work(started, t);
      } catch (error) {
        t.errors.push(`${name}: ${String(error)}`);
        console.error(JSON.stringify({ message: `notify: ${name} failed`, error: String(error) }));
      }
      if (name !== "heartbeat") noteLoop(loops, name, new Date(), t);
      await record(db, started, t).catch((error) =>
        console.warn(`notify: record failed: ${error}`),
      );
      const next = Date.now() + interval;
      while (!stopping && Date.now() < next)
        await new Promise((resolve) => setTimeout(resolve, Math.min(1000, next - Date.now())));
    }
  }
  await Promise.all([
    // Email is a sender too, once SES is set, so the dashboard can say each way that works.
    repeat("heartbeat", 30_000, () =>
      heartbeat(db, bootedAt, [...Object.keys(send), ...(mail ? ["email"] : [])], logging),
    ),
    repeat("plan", 60_000, async (at, t) => planPass(db, at, await days(db, at), t)),
    repeat("deliver", 1000, async (at, t) =>
      deliverPass(
        db,
        send,
        await days(db, at),
        t,
        undefined,
        // A pass ends between batches once it has run this long or the worker is asked to stop,
        // so its tally is recorded while a backlog drains and a deploy is not held up.
        () => !stopping && Date.now() - at.getTime() < DELIVER_PASS_MS,
      ),
    ),
    repeat("mail", 60_000, async (at, t) => {
      if (mail) await mailPass(db, at, mail, t);
    }),
    repeat("prune", 3600_000, (at) => prune(db, at)),
  ]);
}
