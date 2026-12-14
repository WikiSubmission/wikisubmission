// The notify worker's passes: plan each device whose inputs changed, and send what is due (what is
// old is removed by janitor.ts). The database's functions keep the rules that must hold across two workers (a
// delivery claimed once, a sent one never planned again); this module decides what a send's
// outcome does.

import { dateAt } from "@ws/practices";
import {
  ANNOUNCEMENT_FRESH_HOURS,
  type Announcement,
  type Audience,
  type DeviceKind,
  MESSAGE_FRESH_HOURS,
  type NotificationPayload,
  notifySettings,
  type PersonalMessage,
  type PracticePlace,
  streamByKey,
  type TemplateRows,
} from "../_shared/contract/index.ts";
import { type Db, everyRow, type Json, json, type Row } from "../_shared/db.ts";
import { sha256Hex } from "../_shared/hash.ts";
import {
  type DayWords,
  fastingMemo,
  fillCountdown,
  PLAN_EVERY_MINUTES,
  PLAN_VERSION,
  type PlanInput,
  plan,
  planUntil,
  testPayload,
  withinHorizon,
} from "./plan.ts";
import type { Outcome, Sender, Target } from "./send.ts";

const MINUTE = 60_000;

export interface Tally {
  planned: number;
  sent: number;
  retried: number;
  missed: number;
  failed: number;
  disabled: number;
  errors: string[];
}

export const tally = (): Tally => ({
  planned: 0,
  sent: 0,
  retried: 0,
  missed: 0,
  failed: 0,
  disabled: 0,
  errors: [],
});

const DEVICE =
  "id, user_id, kind, address, keys, environment, hour12, locale, enabled, disabled_at, settings, place_label, latitude, longitude, time_zone, plan_hash, owned_since, app_version";

/** A device as the worker reads it, with what it is planned from: the columns DEVICE names. */
type Device = Pick<
  Row<"notification_devices">,
  | "id"
  | "user_id"
  | "kind"
  | "address"
  | "keys"
  | "environment"
  | "hour12"
  | "locale"
  | "enabled"
  | "disabled_at"
  | "settings"
  | "place_label"
  | "latitude"
  | "longitude"
  | "time_zone"
  | "plan_hash"
  | "owned_since"
  | "app_version"
>;

/** A device's platform: the column is text, held to the kinds by its check. */
const kindOf = (device: Pick<Device, "kind">) => device.kind as DeviceKind;

/** The owners' choices, cities and roles, read once a pass for every device that has an owner. */
async function owners(db: Db, ids: string[]) {
  const choices = new Map<string, Map<string, unknown>>();
  const places = new Map<string, PracticePlace>();
  const roles = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 200) {
    const slice = ids.slice(i, i + 200);
    const [prefs, cities, profiles] = await Promise.all([
      everyRow<{ user_id: string; key: string; value: Json }>((from, to) =>
        db
          .from("preferences")
          .select("user_id, key, value")
          .in("user_id", slice)
          // The notification choices, and how the afternoon is worked out (`MIDPOINT_PREFERENCE`).
          .or("key.like.notify.%,key.like.practice.%")
          .order("user_id")
          .order("key")
          .range(from, to),
      ),
      db.from("practice_places").select("*").in("user_id", slice),
      db.from("profiles").select("id, role").in("id", slice),
    ]);
    if (cities.error) throw new Error(cities.error.message);
    if (profiles.error) throw new Error(profiles.error.message);
    for (const p of profiles.data ?? []) roles.set(p.id, p.role);
    for (const p of prefs) {
      const map = choices.get(p.user_id) ?? new Map();
      map.set(p.key, p.value);
      choices.set(p.user_id, map);
    }
    for (const c of cities.data ?? [])
      places.set(c.user_id, {
        label: c.label,
        latitude: c.latitude,
        longitude: c.longitude,
        timeZone: c.time_zone,
      });
  }
  return { choices, places, roles };
}

type Owners = Awaited<ReturnType<typeof owners>>;

/** The titles, bodies and If due an admin set over the code's defaults, by stream; a handful of rows. */
export async function templates(db: Db): Promise<TemplateRows> {
  const { data, error } = await db
    .from("notification_templates")
    .select("stream, title, body, due");
  if (error) throw new Error(`templates: ${error.message}`);
  return Object.fromEntries(
    (data ?? []).map((t) => [t.stream, { title: t.title, body: t.body, due: t.due }]),
  );
}

/** What a device is planned from: its owner's choices and city, or a guest's own. */
function inputFor(
  device: Device,
  who: Owners,
  now: Date,
  days: DayWords[],
  templates: TemplateRows,
  announcements: readonly Announcement[] = [],
  notes: readonly PersonalMessage[] = [],
): PlanInput {
  const guest = (device.settings ?? {}) as Record<string, unknown>;
  const read = device.user_id
    ? (key: string) => who.choices.get(device.user_id as string)?.get(key)
    : (key: string) => guest[key];
  const place = device.user_id
    ? (who.places.get(device.user_id) ?? null)
    : device.latitude !== null && device.longitude !== null && device.time_zone
      ? {
          label: device.place_label ?? "",
          latitude: device.latitude,
          longitude: device.longitude,
          timeZone: device.time_zone,
        }
      : null;
  return {
    settings: notifySettings(read),
    place,
    hour12: device.hour12,
    locale: device.locale,
    now,
    days,
    templates,
    announcements,
    messages: device.user_id ? notes.filter((m) => m.user_id === device.user_id) : [],
    reader: {
      user: device.user_id,
      member: Boolean(device.user_id),
      role: device.user_id ? (who.roles.get(device.user_id) ?? null) : null,
      kind: kindOf(device),
      since: device.owned_since,
      version: device.app_version,
    },
  };
}

/**
 * Announcements that go as notifications, published within ANNOUNCEMENT_FRESH_HOURS and not
 * withdrawn, oldest first. One sent by email alone is the mail's.
 */
export async function announcements(db: Db, now: Date): Promise<Announcement[]> {
  const since = new Date(now.getTime() - ANNOUNCEMENT_FRESH_HOURS * 3600_000).toISOString();
  const { data, error } = await db
    .from("notification_announcements")
    .select("id, title, body, action_href, action_label, audience, published_at")
    .gte("published_at", since)
    .lte("published_at", now.toISOString())
    .is("withdrawn_at", null)
    .eq("by_push", true)
    .order("published_at");
  if (error) throw new Error(`announcements: ${error.message}`);
  return (data ?? []).map((a) => ({ ...a, audience: (a.audience ?? {}) as Audience }));
}

/** Messages for one person written within MESSAGE_FRESH_HOURS, oldest first. */
export async function messages(db: Db, now: Date): Promise<PersonalMessage[]> {
  const since = new Date(now.getTime() - MESSAGE_FRESH_HOURS * 3600_000).toISOString();
  return await everyRow<PersonalMessage>((from, to) =>
    db
      .from("notification_messages")
      .select("id, user_id, stream, title, body, path, created_at")
      .gte("created_at", since)
      .lte("created_at", now.toISOString())
      .order("created_at")
      .order("id")
      .range(from, to),
  );
}

const digest = (value: unknown) => sha256Hex(JSON.stringify(value));

/**
 * Plans every device whose inputs changed since its last plan: its choices, its city, its clock,
 * the day on the city's calendar, the day's words, a title an admin set, an announcement, or a
 * message for its owner; and every device each quarter hour, as the next hour it writes down moves on. An unchanged device
 * costs a hash, not a plan.
 */
export async function planPass(db: Db, now: Date, days: DayWords[], tallied: Tally) {
  const devices = await everyRow<Device>((from, to) =>
    db
      .from("notification_devices")
      .select(DEVICE)
      .eq("enabled", true)
      .is("disabled_at", null)
      .order("id")
      .range(from, to),
  );
  const who = await owners(db, [
    ...new Set(devices.flatMap((d) => (d.user_id ? [d.user_id] : []))),
  ]);
  const [rows, news, notes] = await Promise.all([
    templates(db),
    announcements(db, now),
    messages(db, now),
  ]);
  const fasting = fastingMemo();
  // Each owner's messages found once, not by reading every message for every device; and what
  // every device shares (the day's words, the titles, the announcements) hashed once for all.
  const byOwner = new Map<string, PersonalMessage[]>();
  for (const note of notes) {
    const kept = byOwner.get(note.user_id) ?? [];
    kept.push(note);
    byOwner.set(note.user_id, kept);
  }
  const shared = await digest([days, rows, news.map((a) => a.id)]);
  for (const device of devices) {
    // One device whose city cannot be read (a zone the runtime refuses, as `Factory`) is an error
    // of its own; the others are planned as ever.
    try {
      const mine = device.user_id ? (byOwner.get(device.user_id) ?? []) : [];
      const input = { ...inputFor(device, who, now, days, rows, news, mine), fasting };
      const today = input.place ? dateAt(now, input.place.timeZone) : null;
      const hash = await digest([
        PLAN_VERSION,
        input.settings,
        input.place,
        input.hour12,
        input.locale,
        today,
        // The words, the titles and the announcements, as one hash: a developer who replaces a
        // day plans every device again.
        shared,
        // An app updated past an announcement's versions drops what has not gone.
        input.reader?.version ?? null,
        // A message plans only its owner's devices again.
        (input.messages ?? []).map((m) => m.id),
        // Whose the device is and what they may hear: a sign-in on the phone, a role taken back
        // or given, plans it again rather than waiting for the quarter hour.
        input.reader?.user ?? null,
        input.reader?.role ?? null,
        input.reader?.since ?? null,
        Math.floor(now.getTime() / (PLAN_EVERY_MINUTES * MINUTE)),
      ]);
      if (hash === device.plan_hash) continue;
      const planned = withinHorizon(plan(input), now);
      const { data, error } = await db.rpc("plan_notification_deliveries", {
        p_device: device.id,
        p_hash: hash,
        p_until: planUntil(input.place, now).toISOString(),
        p_planned: json(planned),
        // The ownership this plan was read for: refused if the device changed hands since.
        p_owned_since: device.owned_since,
      });
      if (error) tallied.errors.push(`plan ${device.id}: ${error.message}`);
      else tallied.planned += data ?? 0;
    } catch (error) {
      tallied.errors.push(`plan ${device.id}: ${error instanceof Error ? error.message : error}`);
    }
  }
}

/**
 * Whether a delivery was planned for the device's present ownership. One planned before
 * deliveries named it (null), or a test, is taken as the present owner's.
 */
export function sameOwnership(
  planned: string | null | undefined,
  device: string | null | undefined,
) {
  if (!planned || !device) return true;
  return Date.parse(planned) === Date.parse(device);
}

/** A delivery as a claim hands it over: the claim stamps `claimed_at`, which a finish names. */
export type Delivery = Row<"notification_deliveries"> & { claimed_at: string };

/** What one send's outcome does to its delivery, and whether the device is gone. */
export function decide(
  outcome: Outcome,
  delivery: Pick<Delivery, "attempts" | "expires_at">,
  now: Date,
): {
  status: "sent" | "retry" | "missed" | "failed";
  retryAt?: Date;
  disable?: string;
  error?: string;
} {
  if (outcome.kind === "sent") return { status: "sent" };
  if (outcome.kind === "invalid")
    return { status: "failed", disable: outcome.reason, error: outcome.reason };
  if (outcome.kind === "failed") return { status: "failed", error: outcome.reason };
  // Busy or down, or our own key or topic wrong: try again inside the window, never blame the
  // device. A configuration error waits longer, for someone to fix it.
  const wait =
    outcome.kind === "config"
      ? 5 * MINUTE
      : Math.max(
          (outcome.after ?? 0) * 1000,
          [30_000, 2 * MINUTE, 5 * MINUTE][Math.min(delivery.attempts, 3) - 1] ?? 5 * MINUTE,
        );
  const retryAt = new Date(now.getTime() + wait);
  if (retryAt.getTime() >= Date.parse(delivery.expires_at))
    return { status: "missed", error: outcome.reason };
  return { status: "retry", retryAt, error: outcome.reason };
}

/** How many deliveries one claim takes, and how many of them are sent at a time. */
const CLAIM_SIZE = 50;
const SEND_AT_ONCE = 10;
/**
 * How long after its claim a batch may still send. The database takes a claim back after ten
 * minutes and hands it to whoever asks next; a send begun later than this could go out twice, so
 * what is left of the batch waits for that instead.
 */
const CLAIM_GOOD_MS = 5 * MINUTE;

/**
 * Sends what is due until nothing is: claims a batch, sends it a few at a time, and claims again
 * while a claim returns anything and `more` allows, so a prayer minute shared by many devices
 * goes out within its window. Two workers never hold the same delivery: the claim locks the rows
 * it takes and skips the ones another holds.
 */
export async function deliverPass(
  db: Db,
  senders: Partial<Record<DeviceKind, Sender>>,
  days: DayWords[],
  tallied: Tally,
  now: () => Date = () => new Date(),
  more: () => boolean = () => true,
) {
  do {
    const { data: claimed, error } = await db.rpc("claim_notification_deliveries", {
      p_size: CLAIM_SIZE,
    });
    if (error) throw new Error(error.message);
    const claimedAt = Date.now();
    const batch = (claimed ?? []) as Delivery[];
    if (!batch.length) return;
    const ids = [...new Set(batch.map((d) => d.device_id))];
    const { data: rows, error: read } = await db
      .from("notification_devices")
      .select(DEVICE)
      .in("id", ids);
    if (read) throw new Error(read.message);
    const devices = new Map((rows ?? []).map((d): [string, Device] => [d.id, d]));
    const tests = batch.filter((d) => d.test && !d.payload);
    const who = tests.length
      ? await owners(db, [
          ...new Set(tests.flatMap((t) => devices.get(t.device_id)?.user_id ?? [])),
        ])
      : null;
    const titled = tests.length ? await templates(db) : {};
    const deliver = async (delivery: Delivery) => {
      // A finish that fails or finds nothing to finish is an error of the pass, never a success.
      const finish = async (
        outcome: string,
        extra: { error?: string | null; retry_at?: string | null; payload?: Json } = {},
      ) => {
        // An error, a retry time or a payload left out is null to the function, as its defaults are.
        const { data, error: failed } = await db.rpc("finish_notification_delivery", {
          p_delivery: delivery.id,
          p_claimed_at: delivery.claimed_at,
          p_outcome: outcome,
          ...(extra.error != null ? { p_error: extra.error } : {}),
          ...(extra.retry_at != null ? { p_retry_at: extra.retry_at } : {}),
          ...(extra.payload !== undefined ? { p_payload: extra.payload } : {}),
        });
        if (failed) tallied.errors.push(`finish ${delivery.id}: ${failed.message}`);
        else if (data !== true) tallied.errors.push(`finish ${delivery.id}: no longer being sent`);
        return !failed && data === true;
      };
      const device = devices.get(delivery.device_id);
      if (!device || device.disabled_at || (!device.enabled && !delivery.test)) {
        await finish("cancelled");
        return;
      }
      // Planned for an owner the device no longer has: it was theirs, not this one's.
      if (!sameOwnership(delivery.owned_since, device.owned_since)) {
        await finish("cancelled");
        return;
      }
      let payload = delivery.payload as NotificationPayload | null;
      if (!payload && delivery.stream === "verse") payload = await randomVerse(db, delivery.key);
      if (!payload && who) {
        const built = testPayload(delivery.stream, inputFor(device, who, now(), days, titled));
        payload = built ? { ...built, key: delivery.key } : null;
      }
      if (!payload) {
        tallied.failed++;
        await finish("failed", {
          error: "nothing to send: the stream needs a city or the day's words",
        });
        return;
      }
      if (Date.parse(delivery.expires_at) <= now().getTime()) {
        tallied.missed++;
        await finish("missed", { payload: json(payload) });
        return;
      }
      // A countdown is written as it goes out, so it is true however late the send.
      payload = fillCountdown(payload, now());
      const sender = senders[kindOf(device)];
      if (!sender) {
        tallied.failed++;
        tallied.errors.push(`no sender for ${device.kind}`);
        await finish("failed", {
          error: `${device.kind} is not set up`,
          payload: json(payload),
        });
        return;
      }
      const stream = streamByKey(delivery.stream);
      const outcome = await sender
        .send(
          {
            kind: kindOf(device),
            address: device.address,
            keys: device.keys as Target["keys"],
            environment: device.environment as Target["environment"],
          },
          payload,
          {
            ttl: (Date.parse(delivery.expires_at) - now().getTime()) / 1000,
            urgent: stream?.urgent ?? false,
          },
        )
        .catch((e): Outcome => ({ kind: "retry", reason: String(e) }));
      let verdict = decide(outcome, delivery, now());
      if (outcome.kind === "config") tallied.errors.push(`${device.kind}: ${outcome.reason}`);
      if (verdict.disable) {
        // Only the address that failed is let go: one the device registered afresh while this
        // was sent stands, and the delivery goes again, to it.
        const off = await db
          .from("notification_devices")
          .update({
            disabled_at: now().toISOString(),
            disabled_reason: verdict.disable,
            // An address that no longer works is of no use, and a person asked it be forgotten.
            keys: null,
            address: `gone:${device.id}`,
          })
          .eq("id", device.id)
          .eq("address", device.address)
          .select("id");
        if (off.error) {
          // The device stands as it was, so nothing else of its is cancelled: the next send to
          // the address finds it gone again and lets it go then.
          tallied.errors.push(`disable ${device.id}: ${off.error.message}`);
        } else if (!off.data?.length) {
          verdict = {
            status: "retry",
            retryAt: now(),
            error: `${verdict.disable}; registered again`,
          };
        } else {
          tallied.disabled++;
          // The rest of the batch for this device is cancelled, not sent to the address let go.
          device.disabled_at = now().toISOString();
          const cancelled = await db
            .from("notification_deliveries")
            .update({ status: "cancelled" })
            .eq("device_id", device.id)
            .eq("status", "pending");
          if (cancelled.error)
            tallied.errors.push(`cancel ${device.id}: ${cancelled.error.message}`);
        }
      }
      const done = await finish(verdict.status, {
        error: verdict.error ?? null,
        retry_at: verdict.retryAt?.toISOString() ?? null,
        payload: json(payload),
      });
      if (done) tallied[verdict.status === "retry" ? "retried" : verdict.status]++;
    };
    // A few at a time, each taking the next: one slow push service holds one place, not the batch.
    const waiting = batch[Symbol.iterator]();
    await Promise.all(
      Array.from({ length: SEND_AT_ONCE }, async () => {
        for (const delivery of waiting) {
          if (Date.now() - claimedAt > CLAIM_GOOD_MS) return;
          // One delivery that throws (a read that failed) is an error of its own; its claim is
          // taken back in time, and the rest of the batch goes out.
          await deliver(delivery).catch((e) =>
            tallied.errors.push(`deliver ${delivery.id}: ${e instanceof Error ? e.message : e}`),
          );
        }
      }),
    );
  } while (more());
}

/** How many words a verse sent alone may run to, so it reads whole in a notification. */
const SHORT_VERSE_WORDS = 60;

/**
 * A Ping's random verse: a short one drawn from the whole book, its reference before it, opening it.
 * Draws a few times for one short enough, and keeps the last drawn otherwise.
 */
export async function randomVerse(
  db: Db,
  key: string,
  pick: () => number = Math.random,
): Promise<NotificationPayload | null> {
  const last = await db
    .from("quran_verses")
    .select("verse_index")
    .order("verse_index", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (last.error || !last.data) return null;
  let found: { chapter_number: number; verse_number: number; english: string } | null = null;
  for (let tries = 0; tries < 5; tries++) {
    const { data, error } = await db
      .from("quran_verses")
      .select("chapter_number, verse_number, english")
      .eq("verse_index", 1 + Math.floor(pick() * last.data.verse_index))
      .maybeSingle();
    if (error || !data) continue;
    found = data;
    if (data.english.trim().split(/\s+/).length <= SHORT_VERSE_WORDS) break;
  }
  if (!found) return null;
  return {
    stream: "verse",
    key,
    title: "Random verse",
    body: `[${found.chapter_number}:${found.verse_number}] ${found.english}`,
    path: `/quran/${found.chapter_number}?verse=${found.verse_number}`,
    test: true,
  };
}
