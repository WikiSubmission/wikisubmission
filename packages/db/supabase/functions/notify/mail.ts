// Email, apart from push (EMAIL_STREAMS in the contract): announcements, messages for one person
// and the day's words.
//
// Prayer times and fasting go as a device of the member's would take them, each once, from a member
// with a city who turned them on. Pause all notifications stops every email here too.
//
// An announcement published in the last day to go by email (its title the subject, its message the
// letter) goes once to every member its audience takes with announcements by email on, which they
// are unless they turned them off. A message for one person (their edit access, a request to
// decide) goes once to them while fresh, with Contributions email on, which it is unless turned off.
// The day's verse goes once a day to each member who turned it on, from DAY_EMAIL_HOUR on their
// city's clock (UTC without a city), for that date. Every email is in the brand's template (contract/email.ts).
//
// A member's row is written before the send, so a worker that restarts mid-pass never sends the
// same email twice: a row left `sending` stays unsent rather than risk a second copy, and is marked
// failed after ten minutes. SES's reply is kept as its status and error type, never its message,
// which can quote the address. Each email's token is new and kept only by its hash: the link at
// its foot opens the member's choices of every kind of email (email_choices, set_email_choice),
// and a mail client's one-click unsubscribe turns off the stream it came from (unsubscribe_email),
// both with no sign-in.

import { site } from "@ws/site";
import { designTokens } from "@ws/tokens";
import {
  type Audience,
  DAY_EMAIL_HOUR,
  EMAIL_SUBJECTS,
  type EmailBrand,
  type EmailContent,
  emailBrand,
  emailHtml,
  emailOn,
  emailText,
  inAudience,
  MASTER_PREFERENCE,
  MESSAGE_FRESH_HOURS,
  notifySettings,
  type PracticePlace,
  streamByKey,
} from "../_shared/contract/index.ts";
import { type Db, everyRow } from "../_shared/db.ts";
import { base64url, sha256Hex } from "../_shared/hash.ts";
import { fastingMemo, fillCountdown, type Planned, plan } from "./plan.ts";
import { type SesConfig, type SesResult, sendEmail } from "./ses.ts";
import { type Tally, templates } from "./worker.ts";

/** How long after it was published an announcement is still emailed to a new subscriber. */
const EMAIL_FRESH_HOURS = 24;
/** At most this many emails a pass, so the loop keeps sending notifications in between. */
const EMAILS_PER_PASS = 200;
/** SES allows 14 a second on this account; a pause between sends keeps well under it. */
const PAUSE_MS = 100;

/** The brand, from the design tokens and the site map, at WEB_URL where it is set. */
export const brandFor = (webUrl: string | undefined): EmailBrand =>
  emailBrand(designTokens, {
    name: site.name,
    url: webUrl?.trim() || site.url,
    logo: site.icon,
    status: site.legal.status,
    home: site.url,
  });

/** The sender as a mail client names it: an address alone takes the site's name before it. */
export const senderOf = (from: string) => (from.includes("<") ? from : `${site.name} <${from}>`);

/** A new unsubscribe token, and its hash as the database keeps it (bytea, in hex). */
export async function unsubscribeToken(): Promise<{ token: string; hash: string }> {
  const token = base64url(crypto.getRandomValues(new Uint8Array(32)));
  return { token, hash: `\\x${await sha256Hex(token)}` };
}

export interface MailDeps {
  config: SesConfig;
  brand: EmailBrand;
  send?: (email: Parameters<typeof sendEmail>[1]) => Promise<SesResult>;
  pauseMs?: number;
}

/** A member with an address, as email reads them. */
export interface Reader {
  email: string;
  role: string | null;
  zone: string | null;
  place: PracticePlace | null;
  choices: Map<string, unknown>;
}

/** How late a prayer's or a fast's email may still go: past this, it is not news. */
const PRACTICE_LATE_MS = 10 * 60_000;

/** The date and hour on a clock, by time zone; UTC for none or one the runtime does not know. */
export function localClock(now: Date, zone: string | null): { date: string; hour: number } {
  const read = (tz: string) => {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    return { date: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) };
  };
  try {
    return read(zone ?? "UTC");
  } catch {
    return read("UTC");
  }
}

/** The day's verse as its email, and a way to it. */
export function dayEmail(words: {
  verse_id: string;
  english: string;
}): Omit<EmailContent, "manage" | "recipient"> {
  const [chapter, number] = words.verse_id.split(":");
  return {
    // One subject, so a mail client threads the mornings into one conversation.
    subject: EMAIL_SUBJECTS.verse,
    // The verse in the scripture face, its reference before it.
    verse: { key: words.verse_id, text: words.english },
    body: "",
    action: { label: `Read ${words.verse_id}`, href: `/quran/${chapter}?verse=${number}` },
  };
}

/**
 * An announcement as its email says it: its own subject, heading, letter and button, as the
 * composer wrote the email; one published before the email had its own words says the
 * notification's.
 */
export function announcementEmail(a: {
  title: string;
  body: string;
  action_href: string | null;
  action_label: string | null;
  email_subject: string | null;
  email_title: string | null;
  email_body: string | null;
  email_action_href: string | null;
  email_action_label: string | null;
}) {
  if (a.email_subject && a.email_body)
    return {
      subject: a.email_subject,
      title: a.email_title,
      body: a.email_body,
      action: a.email_action_href
        ? { label: a.email_action_label ?? "Read more", href: a.email_action_href }
        : null,
    };
  return {
    subject: a.title,
    body: a.body,
    action: a.action_href ? { label: a.action_label ?? "Read more", href: a.action_href } : null,
  };
}

/** The button a message's email carries: the page it opens, said for where it leads. */
export function messageAction(path: string | null): { label: string; href: string } | null {
  if (!path) return null;
  if (path.startsWith("/dashboard/organization/requests"))
    return { label: "Review requests", href: path };
  if (path.startsWith("/communities/")) return { label: "Open the community", href: path };
  if (path.startsWith("/dashboard/member/access")) return { label: "Your permissions", href: path };
  return { label: "Open", href: path };
}

/** Every member with an address, their role, their city's zone and their email choices. */
async function readers(db: Db): Promise<Map<string, Reader>> {
  const people = await everyRow<{ id: string; email: string | null; role: string | null }>(
    (from, to) =>
      db
        .from("profiles")
        .select("id, email, role")
        .not("email", "is", null)
        .order("id")
        .range(from, to),
  );
  const out = new Map<string, Reader>();
  for (const p of people)
    if (p.email)
      out.set(p.id, { email: p.email, role: p.role, zone: null, place: null, choices: new Map() });
  if (!out.size) return out;
  const [prefs, places] = await Promise.all([
    everyRow<{ user_id: string; key: string; value: unknown }>((from, to) =>
      db
        .from("preferences")
        .select("user_id, key, value")
        .or("key.like.email.%,key.like.notify.%,key.like.practice.%")
        .order("user_id")
        .order("key")
        .range(from, to),
    ),
    everyRow<{
      user_id: string;
      label: string;
      latitude: number;
      longitude: number;
      time_zone: string;
    }>((from, to) =>
      db
        .from("practice_places")
        .select("user_id, label, latitude, longitude, time_zone")
        .order("user_id")
        .range(from, to),
    ),
  ]);
  for (const p of prefs) out.get(p.user_id)?.choices.set(p.key, p.value);
  for (const p of places) {
    const r = out.get(p.user_id);
    if (!r) continue;
    r.zone = p.time_zone;
    r.place = {
      label: p.label,
      latitude: p.latitude,
      longitude: p.longitude,
      timeZone: p.time_zone,
    };
  }
  return out;
}

/** How long a row may say `sending` before the send is taken to have died with its worker. */
const STUCK_MS = 10 * 60_000;

/** Emails what is owed, up to EMAILS_PER_PASS. Counts what went in the pass's tally. */
export async function mailPass(db: Db, now: Date, deps: MailDeps, tallied: Tally) {
  // A worker stopped between a row and its send leaves the row `sending`. Past ten minutes it is
  // failed, so the log says what happened; it is never sent again, as a second copy could be.
  const stuck = await db
    .from("notification_emails")
    .update({ status: "failed", error: "the worker stopped while sending" })
    .eq("status", "sending")
    .lt("created_at", new Date(now.getTime() - STUCK_MS).toISOString());
  if (stuck.error) tallied.errors.push(`emails: ${stuck.error.message}`);
  const since = new Date(now.getTime() - EMAIL_FRESH_HOURS * 3600_000).toISOString();
  const day = (n: number) => new Date(now.getTime() + n * 86400_000).toISOString().slice(0, 10);
  const [news, days] = await Promise.all([
    db
      .from("notification_announcements")
      .select(
        "id, title, body, action_href, action_label, audience, email_subject, email_title, email_body, email_action_href, email_action_label",
      )
      .gte("published_at", since)
      .lte("published_at", now.toISOString())
      .is("withdrawn_at", null)
      .eq("by_email", true)
      .order("published_at"),
    db
      .from("quran_days")
      .select("date, verse_id, quran_verses!quran_days_verse_id_fkey(english)")
      .gte("date", day(-1))
      .lte("date", day(1)),
  ]);
  if (news.error) throw new Error(`emails: ${news.error.message}`);
  if (days.error) throw new Error(`emails: ${days.error.message}`);
  const wordsOn = new Map(
    (days.data ?? []).flatMap((d) => {
      const english = (d.quran_verses as { english?: string } | null)?.english;
      return english ? [[d.date, { ...d, english }] as const] : [];
    }),
  );
  // The day's words go to anyone who took them; announcements to anyone not opted out.
  // A member who paused everything takes no email either; account emails do not come this way.
  const readersOf = new Map(
    [...(await readers(db))].filter(([, r]) => r.choices.get(MASTER_PREFERENCE) !== false),
  );
  if (!readersOf.size) return;

  const send = deps.send ?? ((email) => sendEmail(deps.config, email));
  let budget = EMAILS_PER_PASS;
  /** One email to one member, once: the row first, then the send, then how it went. */
  const deliver = async (
    row: { announcement_id: string } | { message_id: string } | { day: string } | { key: string },
    user: string,
    reader: Reader,
    content: Omit<EmailContent, "manage" | "recipient">,
  ): Promise<"sent" | "skipped" | "stop"> => {
    const { token, hash } = await unsubscribeToken();
    const claimed = await db
      .from("notification_emails")
      .insert({
        ...row,
        user_id: user,
        status: "sending",
        unsubscribe_hash: hash,
        // The words it went with, as the log reads them: a verse ahead of the body, as a push
        // carries it.
        subject: content.subject,
        title: content.title ?? null,
        body: [content.verse ? `[${content.verse.key}] ${content.verse.text}` : "", content.body]
          .filter(Boolean)
          .join("\n\n"),
      })
      .select("id");
    if (claimed.error) {
      if (claimed.error.code === "23505") return "skipped";
      throw new Error(`emails: ${claimed.error.message}`);
    }
    const id = claimed.data?.[0]?.id as string;
    // The link at the foot opens every kind of email the member takes; a mail client's own
    // unsubscribe, posted in one click, stops this kind alone.
    const manage = `${deps.brand.url}/email/preferences?token=${token}`;
    const full = { ...content, manage, recipient: reader.email };
    const result = await send({
      to: reader.email,
      subject: full.subject,
      text: emailText(full, deps.brand),
      html: emailHtml(full, deps.brand),
      unsubscribe: `${deps.brand.url}/email/unsubscribe/one-click?token=${token}`,
    });
    // A send SES may take later gives its row back, so the next pass sends it.
    const rows = db.from("notification_emails");
    const { error } = await (result.kind === "failed" && result.retry
      ? rows.delete()
      : rows.update(
          result.kind === "sent"
            ? { status: "sent", sent_at: new Date().toISOString(), error: null }
            : { status: "failed", error: result.reason.slice(0, 500) },
        )
    ).eq("id", id);
    if (error) tallied.errors.push(`emails: ${error.message}`);
    await new Promise((r) => setTimeout(r, deps.pauseMs ?? PAUSE_MS));
    if (result.kind === "sent") {
      tallied.sent++;
      return "sent";
    }
    tallied.failed++;
    tallied.errors.push(`email: ${result.reason}`);
    // SES throttling or down: stop the pass; the rest go on the next.
    return result.retry ? "stop" : "sent";
  };

  for (const a of news.data ?? []) {
    const done = await everyRow<{ user_id: string }>((from, to) =>
      db
        .from("notification_emails")
        .select("user_id")
        .eq("announcement_id", a.id)
        .order("user_id")
        .range(from, to),
    );
    const had = new Set(done.map((d) => d.user_id));
    const audience = (a.audience ?? {}) as Audience;
    for (const [user, reader] of readersOf) {
      if (had.has(user) || !emailOn("email.announcements", (k) => reader.choices.get(k))) continue;
      if (
        !inAudience(audience, {
          user,
          member: true,
          role: reader.role,
          kind: null,
          zone: reader.zone,
        })
      )
        continue;
      if (budget-- <= 0) return;
      const went = await deliver({ announcement_id: a.id }, user, reader, announcementEmail(a));
      if (went === "stop") return;
    }
  }

  // Messages for one person, each once while fresh, to its person alone.
  const notes = await db
    .from("notification_messages")
    .select("id, user_id, title, body, path")
    .gte("created_at", new Date(now.getTime() - MESSAGE_FRESH_HOURS * 3600_000).toISOString())
    .lte("created_at", now.toISOString())
    .order("created_at");
  if (notes.error) throw new Error(`emails: ${notes.error.message}`);
  if (notes.data?.length) {
    const sent = await db
      .from("notification_emails")
      .select("message_id")
      .in(
        "message_id",
        notes.data.map((m) => m.id),
      );
    if (sent.error) throw new Error(`emails: ${sent.error.message}`);
    const had = new Set((sent.data ?? []).map((r) => r.message_id));
    for (const m of notes.data) {
      const reader = readersOf.get(m.user_id);
      if (had.has(m.id) || !reader || !emailOn("email.account", (k) => reader.choices.get(k)))
        continue;
      if (budget-- <= 0) return;
      const went = await deliver({ message_id: m.id }, m.user_id, reader, {
        subject: m.title,
        body: m.body,
        action: messageAction(m.path),
      });
      if (went === "stop") return;
    }
  }

  // Prayer times and fasting by email: what a device of the member's would take now, as their
  // own choices of prayers and lead say (their push switches and pause aside), each once.
  const titled = await templates(db);
  const practiceRows = await everyRow<{ key: string | null; user_id: string }>((from, to) =>
    db
      .from("notification_emails")
      .select("key, user_id")
      .not("key", "is", null)
      .gte("created_at", new Date(now.getTime() - 86400_000).toISOString())
      .order("user_id")
      .range(from, to),
  );
  const practiced = new Set(practiceRows.map((r) => `${r.key}|${r.user_id}`));
  const fasting = fastingMemo();
  for (const [user, reader] of readersOf) {
    const read = (k: string) => reader.choices.get(k);
    const prayer = emailOn("email.prayer", read);
    const takesFasting = emailOn("email.fasting", read);
    if ((!prayer && !takesFasting) || !reader.place) continue;
    // One member whose city cannot be read (a zone the runtime refuses) is an error of their own;
    // the others are mailed as ever.
    let due: Planned[];
    try {
      // The group switches are push's; email has its own. The pause is already out (paused
      // members are not read here), and each prayer's own choice holds.
      const settings = notifySettings((k) =>
        k === MASTER_PREFERENCE || k === "notify.prayer" || k === "notify.fasting" ? true : read(k),
      );
      for (const k of Object.keys(settings.streams)) {
        const group = streamByKey(k)?.group;
        const keep = (prayer && group === "prayer") || (takesFasting && group === "fasting");
        if (!keep) settings.streams[k] = false;
      }
      // Planned from a little back, so a delivery that fell due between passes is still found.
      due = plan({
        settings,
        place: reader.place,
        hour12: true,
        locale: "en-US",
        now: new Date(now.getTime() - PRACTICE_LATE_MS),
        days: [],
        templates: titled,
        fasting,
      }).filter((p) => {
        const at = Date.parse(p.due_at);
        return at <= now.getTime() && now.getTime() - at < PRACTICE_LATE_MS;
      });
    } catch (error) {
      tallied.errors.push(`email ${user}: ${error instanceof Error ? error.message : error}`);
      continue;
    }
    for (const p of due) {
      if (practiced.has(`${p.key}|${user}`)) continue;
      const filled = fillCountdown({ ...p.payload, ...(p.at ? { at: p.at } : {}) }, now);
      if (budget-- <= 0) return;
      const praying = streamByKey(p.stream)?.group === "prayer";
      // What is coming heads the letter ("Noon prayer coming up"), how long until it beneath,
      // and the city the time is for at its foot.
      const went = await deliver({ key: p.key }, user, reader, {
        subject: praying ? EMAIL_SUBJECTS.prayer : EMAIL_SUBJECTS.fasting,
        title: filled.title,
        body: filled.body,
        action: filled.path
          ? { label: praying ? "Prayer times" : "Fasting", href: filled.path }
          : null,
        note: reader.place?.label ?? null,
      });
      if (went === "stop") return;
    }
  }

  // The day emails already written for the dates any clock may be on, so a member is not tried again.
  const dayRows = await everyRow<{ day: string | null; user_id: string }>((from, to) =>
    db
      .from("notification_emails")
      .select("day, user_id")
      .gte("day", day(-1))
      .lte("day", day(1))
      .order("day")
      .order("user_id")
      .range(from, to),
  );
  const mailed = new Set(dayRows.map((r) => `${r.day}|${r.user_id}`));
  for (const [user, reader] of readersOf) {
    const read = (k: string) => reader.choices.get(k);
    if (!emailOn("email.day.verse", read)) continue;
    const clock = localClock(now, reader.zone);
    const words = wordsOn.get(clock.date);
    if (clock.hour < DAY_EMAIL_HOUR || !words || mailed.has(`${clock.date}|${user}`)) continue;
    if (budget-- <= 0) return;
    const went = await deliver({ day: clock.date }, user, reader, dayEmail(words));
    if (went === "stop") return;
  }
}
