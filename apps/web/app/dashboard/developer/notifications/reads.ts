import "server-only";

import type { Returns } from "@ws/db";
import { type Audience, STREAM_GROUPS, streamByKey, testByKey } from "@ws/db/contract";
import { authClient } from "../../../../lib/auth/server";
import { profileName } from "../../../../lib/dashboard/profiles";

/** The worker says it is alive each minute; past this it reads as stopped. */
export const STOPPED_AFTER_MS = 3 * 60_000;
/** The devices and deliveries a table shows at once, newest first. */
export const DEVICE_PAGE = 200;
export const DELIVERY_PAGE = 100;

export const DELIVERY_STATUSES = ["pending", "sent", "missed", "failed", "cancelled"] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

import { deviceLabels } from "./device-names";

export { KIND_LABEL } from "./device-names";

/**
 * The ways a notification goes out, as the log names them: a device's platform, or an inbox.
 * `kind` is the device kind the worker's sender is named by (email is its own).
 */
export const CHANNELS = {
  ios: { label: "iPhone", many: "iPhones", kind: "apns" },
  android: { label: "Android", many: "Android", kind: "fcm" },
  web: { label: "Browser", many: "browsers", kind: "web" },
  email: { label: "Email", many: "emails", kind: "email" },
} as const;
export type Channel = keyof typeof CHANNELS;
export const isChannel = (c: unknown): c is Channel =>
  typeof c === "string" && Object.hasOwn(CHANNELS, c);

/** A delivery's stream as a person reads it: "Prayer times: Dawn", or a test's kind. */
export function streamLabel(stream: string, test: boolean): string {
  const s = streamByKey(stream);
  if (s) {
    const title =
      s.group === "day" || s.group === "announcements"
        ? s.title
        : `${STREAM_GROUPS[s.group].title}: ${s.title}`;
    return test ? `${title} (test)` : title;
  }
  const kind = testByKey(stream);
  return kind ? `${kind.title} (test)` : stream;
}

export const DEVICE_COLUMNS =
  "id, user_id, kind, label, environment, app_version, locale, enabled, created_at, seen_at, disabled_at, disabled_reason" as const;

/** The names of the accounts that own devices, by id. */
async function ownerProfiles(ids: string[]) {
  if (!ids.length) return {};
  const db = await authClient();
  const { data, error } = await db.from("profiles").select("id, display_name, email").in("id", ids);
  if (error) throw new Error(`device owners: ${error.message}`);
  return Object.fromEntries(
    (data ?? []).map((p) => [p.id, { name: profileName(p), email: p.email }]),
  );
}

/** The worker's own row, or null before it first ran. */
export async function workerState() {
  const db = await authClient();
  const { data, error } = await db
    .from("notification_worker")
    .select("started_at, seen_at, senders, dry_run")
    .maybeSingle();
  if (error) throw new Error(`notify worker: ${error.message}`);
  return data;
}

/**
 * The last day's pushes and emails counted by how they ended (an email is sent or failed, never
 * missed), what waits due within the hour (the worker writes down no further ahead), and when the
 * next is due, each counted by the database.
 */
export async function deliveryTotals() {
  const db = await authClient();
  const since = new Date(Date.now() - 86400_000).toISOString();
  const counted = (status: DeliveryStatus) =>
    db
      .from("notification_deliveries")
      .select("id", { count: "exact", head: true })
      .eq("status", status)
      .gte("due_at", since);
  const mailed = (status: "sent" | "failed") =>
    db
      .from("notification_emails")
      .select("id", { count: "exact", head: true })
      .eq("status", status)
      .gte("created_at", since);
  const [sent, missed, failed, pending, next, emailsSent, emailsFailed] = await Promise.all([
    counted("sent"),
    counted("missed"),
    counted("failed"),
    db
      .from("notification_deliveries")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending")
      .lt("due_at", new Date(Date.now() + 3600_000).toISOString()),
    db
      .from("notification_deliveries")
      .select("due_at")
      .eq("status", "pending")
      .order("due_at")
      .limit(1)
      .maybeSingle(),
    mailed("sent"),
    mailed("failed"),
  ]);
  for (const r of [sent, missed, failed, pending, next, emailsSent, emailsFailed])
    if (r.error) throw new Error(`delivery totals: ${r.error.message}`);
  return {
    sent: (sent.count ?? 0) + (emailsSent.count ?? 0),
    missed: missed.count ?? 0,
    failed: (failed.count ?? 0) + (emailsFailed.count ?? 0),
    pending: pending.count ?? 0,
    nextDue: next.data?.due_at ?? null,
  };
}

/** Every device, last seen first, with its owner's name. */
export async function devices() {
  const db = await authClient();
  const { data, error } = await db
    .from("notification_devices")
    .select(DEVICE_COLUMNS)
    .order("seen_at", { ascending: false })
    .limit(DEVICE_PAGE);
  if (error) throw new Error(`devices: ${error.message}`);
  const rows = data ?? [];
  const owners = [...new Set(rows.flatMap((d) => (d.user_id ? [d.user_id] : [])))];
  const [names, labels] = await Promise.all([ownerProfiles(owners), accountLabels(owners)]);
  return rows.map((d) => ({
    ...d,
    label: labels.get(d.id) ?? d.label,
    owner: d.user_id ? (names[d.user_id]?.name ?? "An account") : null,
  }));
}

/**
 * The names of every device the accounts own, numbered where one account has two alike
 * (`deviceLabels`), read whole so a device is called the same in the table and its sheet.
 */
async function accountLabels(owners: string[]): Promise<Map<string, string>> {
  if (!owners.length) return new Map();
  const db = await authClient();
  const { data, error } = await db
    .from("notification_devices")
    .select("id, user_id, kind, label, created_at")
    .in("user_id", owners);
  if (error) throw new Error(`device names: ${error.message}`);
  const byOwner = new Map<string, NonNullable<typeof data>>();
  for (const d of data ?? [])
    byOwner.set(d.user_id ?? "", [...(byOwner.get(d.user_id ?? "") ?? []), d]);
  return new Map([...byOwner.values()].flatMap((list) => [...deviceLabels(list)]));
}

export type Device = Awaited<ReturnType<typeof devices>>[number];

/** One device with its owner's name, or null. */
export async function device(id: string): Promise<Device | null> {
  const db = await authClient();
  const { data, error } = await db
    .from("notification_devices")
    .select(DEVICE_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`device: ${error.message}`);
  if (!data) return null;
  const owners = data.user_id ? [data.user_id] : [];
  const [names, labels] = await Promise.all([ownerProfiles(owners), accountLabels(owners)]);
  return {
    ...data,
    label: labels.get(data.id) ?? data.label,
    owner: data.user_id ? (names[data.user_id]?.name ?? "An account") : null,
  };
}

export const DELIVERY_COLUMNS =
  "id, device_id, stream, due_at, test, status, attempts, last_error, sent_at, payload" as const;

/**
 * The latest deliveries, by when they were due, newest first: one status, or all; one device, or
 * all. Each carries its device's label.
 */
export async function deliveries(filter: { status?: DeliveryStatus; device?: string }) {
  const db = await authClient();
  let read = db.from("notification_deliveries").select(DELIVERY_COLUMNS);
  if (filter.status) read = read.eq("status", filter.status);
  if (filter.device) read = read.eq("device_id", filter.device);
  const { data, error } = await read.order("due_at", { ascending: false }).limit(DELIVERY_PAGE);
  if (error) throw new Error(`deliveries: ${error.message}`);
  const rows = data ?? [];
  const ids = [...new Set(rows.map((d) => d.device_id))];
  const labels = new Map<string, string>();
  if (ids.length && !filter.device) {
    const { data: found, error: read } = await db
      .from("notification_devices")
      .select("id, label")
      .in("id", ids);
    if (read) throw new Error(`deliveries: ${read.message}`);
    for (const d of found ?? []) labels.set(d.id, d.label);
  }
  return rows.map((d) => {
    const payload = d.payload as { title?: unknown; body?: unknown } | null;
    return {
      ...d,
      device: labels.get(d.device_id) ?? null,
      title: typeof payload?.title === "string" ? payload.title : null,
      body: typeof payload?.body === "string" ? payload.body : null,
    };
  });
}

export type Delivery = Awaited<ReturnType<typeof deliveries>>[number];

/** The titles and bodies an admin set, by stream, with when each last changed. */
export async function templateRows() {
  const db = await authClient();
  const { data, error } = await db
    .from("notification_templates")
    .select("stream, title, body, due, updated_at");
  if (error) throw new Error(`notification templates: ${error.message}`);
  return new Map((data ?? []).map((t) => [t.stream, t]));
}

/** How many notifications Activity shows at once, newest due first. */
export const GROUP_PAGE = 100;

/**
 * A row of `notification_activity`, as the database groups a notification's deliveries: the
 * generated row, with what its JSON columns hold and the columns a group may lack, neither of
 * which a function's generated return can say.
 */
type ActivityRow = Omit<
  Returns<"notification_activity">[number],
  "late" | "title" | "body" | "counts" | "errors" | "sample" | "channels"
> & {
  late: number | null;
  title: string | null;
  body: string | null;
  counts: Partial<Record<string, number>>;
  errors: Record<string, number>;
  channels: Partial<Record<Channel, number>>;
  sample: Array<{
    id: string;
    channel: Channel;
    device: string | null;
    label: string | null;
    owner: string | null;
    status: string;
    error: string | null;
  }>;
};

/**
 * The last month's notifications, one row a notification rather than one a device or an inbox:
 * its pushes and its emails share a key (the stream and its day, or the announcement or message),
 * and a test stands alone. The database groups and counts them (`notification_activity`), so a
 * row's counts are of every send it has, however many: by status, by channel, by the people and
 * the guests' devices it went to, and by the reason any failed. A row names its first 25
 * recipients, each with its owner; the rest are counted. One status or one channel narrows what is
 * counted. A planned one is due on each device at its own city's time, so a group keeps its first
 * and last due, and, of the pushes sent, the furthest any went past its own time.
 */
export async function deliveryGroups(status?: DeliveryStatus, channel?: Channel) {
  const db = await authClient();
  const { data, error } = await db.rpc("notification_activity", {
    ...(status ? { p_status: status } : {}),
    ...(channel ? { p_channel: channel } : {}),
    p_limit: GROUP_PAGE,
  });
  if (error) throw new Error(`deliveries: ${error.message}`);
  const rows = (data ?? []) as ActivityRow[];
  const names = await ownerProfiles([
    ...new Set(rows.flatMap((g) => g.sample.flatMap((d) => (d.owner ? [d.owner] : [])))),
  ]);
  return rows.map((g) => ({
    key: g.key,
    stream: g.stream,
    test: g.test,
    due: g.due,
    lastDue: g.last_due,
    /** Of those sent, the most seconds any went after its own due time; null before any. */
    late: g.late,
    title: g.title,
    body: g.body,
    counts: g.counts ?? {},
    /** How many it went to by each channel. */
    channels: g.channels ?? {},
    /** How many devices and inboxes it went to, the people among them, and the guests' devices. */
    total: g.devices,
    people: g.people,
    guests: g.guests,
    /** Why any failed, each reason with how many it stopped. */
    errors: g.errors,
    /** The first of its recipients, each with its owner; `total` says how many there are. */
    recipients: g.sample.map((d) => ({
      id: d.id,
      channel: d.channel,
      device: d.device,
      label: d.label,
      status: d.status,
      error: d.error,
      owner: d.owner
        ? {
            id: d.owner,
            name: names[d.owner]?.name ?? "An account",
            email: names[d.owner]?.email ?? null,
          }
        : null,
    })),
  }));
}

export type DeliveryGroup = Awaited<ReturnType<typeof deliveryGroups>>[number];

/** How far back the Days page looks, and how far ahead the worker writes. */
const DAYS_BACK = 14;
export const DAYS_AHEAD = 2;

/**
 * The day's words from DAYS_BACK days ago to DAYS_AHEAD on (by UTC), newest first, each with its
 * verse's English and note; a date ahead with no record is listed as not written.
 */
export async function quranDays(now = new Date()) {
  const db = await authClient();
  const day = (n: number) => new Date(now.getTime() + n * 86400_000).toISOString().slice(0, 10);
  const { data, error } = await db
    .from("quran_days")
    .select(
      "date, theme, verse_id, heading, reminder, model, written_at, edited_at, quran_verses!quran_days_verse_id_fkey(english)",
    )
    .gte("date", day(-DAYS_BACK))
    .lte("date", day(DAYS_AHEAD))
    .order("date", { ascending: false });
  if (error) throw new Error(`quran days: ${error.message}`);
  const written = new Map((data ?? []).map((d) => [d.date, d]));
  return Array.from({ length: DAYS_BACK + DAYS_AHEAD + 1 }, (_, i) => day(DAYS_AHEAD - i)).map(
    (date) => {
      const d = written.get(date);
      return {
        date,
        open: date >= day(0),
        written: d
          ? {
              theme: d.theme,
              verse: d.verse_id,
              text: (d.quran_verses as { english?: string } | null)?.english ?? "",
              heading: d.heading,
              reminder: d.reminder,
              edited: d.edited_at !== null,
            }
          : null,
      };
    },
  );
}

export type QuranDay = Awaited<ReturnType<typeof quranDays>>[number];

/**
 * The latest announcements, newest first, each with its deliveries counted by status and, for one
 * with an email, its emails too.
 */
export async function announcementRows() {
  const db = await authClient();
  const { data, error } = await db
    .from("notification_announcements")
    .select(
      "id, title, body, action_href, action_label, audience, published_at, withdrawn_at, by_push, by_email, email_subject, email_title, email_body, email_action_href, email_action_label",
    )
    .order("published_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(`announcements: ${error.message}`);
  const keys = (data ?? []).map((a) => `announcements:${a.id}`);
  const sent = keys.length
    ? await db
        .from("notification_deliveries")
        .select("key, status, notification_devices(user_id)")
        .in("key", keys)
    : { data: [], error: null };
  if (sent.error) throw new Error(`announcements: ${sent.error.message}`);
  const counts = new Map<string, Partial<Record<string, number>>>();
  const notified = new Map<string, Recipients>();
  for (const d of sent.data ?? []) {
    const c = counts.get(d.key) ?? {};
    c[d.status] = (c[d.status] ?? 0) + 1;
    counts.set(d.key, c);
    const r = notified.get(d.key) ?? { people: new Set<string>(), guests: 0 };
    const owner = d.notification_devices?.user_id;
    if (owner) r.people.add(owner);
    else r.guests++;
    notified.set(d.key, r);
  }
  const ids = (data ?? []).filter((a) => a.by_email).map((a) => a.id);
  const mailed = ids.length
    ? await db
        .from("notification_emails")
        .select("announcement_id, status, user_id")
        .in("announcement_id", ids)
    : { data: [], error: null };
  if (mailed.error) throw new Error(`announcements: ${mailed.error.message}`);
  const emails = new Map<string, Partial<Record<string, number>>>();
  const emailed = new Map<string, Set<string>>();
  for (const m of mailed.data ?? []) {
    if (!m.announcement_id) continue;
    const c = emails.get(m.announcement_id) ?? {};
    c[m.status] = (c[m.status] ?? 0) + 1;
    emails.set(m.announcement_id, c);
    emailed.set(m.announcement_id, (emailed.get(m.announcement_id) ?? new Set()).add(m.user_id));
  }
  const people = new Set<string>();
  for (const a of data ?? []) for (const p of (a.audience as Audience)?.people ?? []) people.add(p);
  for (const r of notified.values()) for (const p of r.people) people.add(p);
  for (const set of emailed.values()) for (const p of set) people.add(p);
  const profiles: Record<string, { name: string; email: string | null } | undefined> =
    await ownerProfiles([...people]);
  const named = (list: Iterable<string>) =>
    [...list].map((id) => ({ id, name: profiles[id]?.name ?? "A removed account" }));
  return (data ?? []).map((a) => {
    const audience = (a.audience ?? {}) as Audience;
    const pushed = notified.get(`announcements:${a.id}`);
    return {
      ...a,
      audience,
      counts: counts.get(`announcements:${a.id}`) ?? {},
      emails: a.by_email ? (emails.get(a.id) ?? {}) : null,
      /** The people chosen by name, in the order they were chosen. */
      chosen: named(audience.people ?? []),
      /** Whose devices it was planned for, and how many guests' devices. */
      notified: { people: named(pushed?.people ?? []), guests: pushed?.guests ?? 0 },
      /** Whose inboxes it was written to. */
      emailed: named(emailed.get(a.id) ?? []),
    };
  });
}

type Recipients = { people: Set<string>; guests: number };

export type AnnouncementRow = Awaited<ReturnType<typeof announcementRows>>[number];

/**
 * The next notifications to go, one row each however many devices take it: its stream, when it
 * is due, and how many devices wait for it. Reads the next 300 waiting deliveries.
 */
export async function comingUp(limit = 6, now = new Date()) {
  const db = await authClient();
  const { data, error } = await db
    .from("notification_deliveries")
    .select("stream, key, test, due_at")
    .eq("status", "pending")
    .gte("due_at", now.toISOString())
    .order("due_at")
    .limit(300);
  if (error) throw new Error(`coming up: ${error.message}`);
  const groups = new Map<string, { stream: string; test: boolean; due: string; devices: number }>();
  for (const d of data ?? []) {
    const key = d.test ? `test:${d.key}` : d.key;
    const g = groups.get(key) ?? { stream: d.stream, test: d.test, due: d.due_at, devices: 0 };
    g.devices++;
    groups.set(key, g);
  }
  return [...groups.values()].slice(0, limit);
}

/**
 * What needs someone, each counted: deliveries still sending after ten minutes, deliveries more
 * than ten minutes past due and never picked up, today's or tomorrow's words not written (by
 * UTC), and the devices of each kind that take notifications, so a kind no sender serves is seen.
 */
export async function attention(now = new Date()) {
  const db = await authClient();
  const day = (n: number) => new Date(now.getTime() + n * 86400_000).toISOString().slice(0, 10);
  const late = new Date(now.getTime() - 600_000).toISOString();
  const live = (kind: string) =>
    db
      .from("notification_devices")
      .select("id", { count: "exact", head: true })
      .eq("kind", kind)
      .eq("enabled", true)
      .is("disabled_at", null);
  const [stuck, overdue, days, apns, fcm, web] = await Promise.all([
    db
      .from("notification_deliveries")
      .select("id", { count: "exact", head: true })
      .eq("status", "sending")
      .lt("due_at", late),
    db
      .from("notification_deliveries")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending")
      .lt("due_at", late),
    db
      .from("quran_days")
      .select("date")
      .in("date", [day(0), day(1)]),
    live("apns"),
    live("fcm"),
    live("web"),
  ]);
  for (const r of [stuck, overdue, days, apns, fcm, web])
    if (r.error) throw new Error(`attention: ${r.error.message}`);
  const written = new Set((days.data ?? []).map((d) => d.date));
  return {
    stuck: stuck.count ?? 0,
    overdue: overdue.count ?? 0,
    devices: { apns: apns.count ?? 0, fcm: fcm.count ?? 0, web: web.count ?? 0 } as Record<
      string,
      number
    >,
    daysMissing: [day(0), day(1)].filter((d) => !written.has(d)),
  };
}

/** The worker's most recent pass that did something or failed, or null before its first. */
export async function latestPass() {
  const db = await authClient();
  const { data, error } = await db
    .from("notification_runs")
    .select("ok, started_at, error")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`notify passes: ${error.message}`);
  return data;
}

/**
 * Pushes and emails sent each of the last `days` days by UTC, oldest first, a day with none at
 * zero, with the tests and the emails among them. Read in pages; the worker keeps a month.
 */
export async function sentByDay(days = 14, now = new Date()) {
  const db = await authClient();
  const since = new Date(now.getTime() - (days - 1) * 86400_000).toISOString().slice(0, 10);
  const rows: Array<{ sent_at: string | null; test: boolean }> = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("notification_deliveries")
      .select("sent_at, test")
      .eq("status", "sent")
      .gte("sent_at", `${since}T00:00:00Z`)
      .order("sent_at")
      .range(from, from + 999);
    if (error) throw new Error(`sent by day: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const mails: Array<{ sent_at: string | null }> = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("notification_emails")
      .select("sent_at")
      .eq("status", "sent")
      .gte("sent_at", `${since}T00:00:00Z`)
      .order("sent_at")
      .range(from, from + 999);
    if (error) throw new Error(`sent by day: ${error.message}`);
    mails.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const out = Array.from({ length: days }, (_, i) => ({
    date: new Date(now.getTime() - (days - 1 - i) * 86400_000).toISOString().slice(0, 10),
    sent: 0,
    tests: 0,
    emails: 0,
  }));
  const at = new Map(out.map((d) => [d.date, d]));
  for (const r of rows) {
    const d = r.sent_at ? at.get(r.sent_at.slice(0, 10)) : undefined;
    if (!d) continue;
    d.sent++;
    if (r.test) d.tests++;
  }
  for (const r of mails) {
    const d = r.sent_at ? at.get(r.sent_at.slice(0, 10)) : undefined;
    if (!d) continue;
    d.sent++;
    d.emails++;
  }
  return out;
}
