// What a device should be sent, today and tomorrow on its city's clock, from its owner's choices:
// pure, so the times are tested apart from the database and the push services. Every instant comes
// from @ws/practices for a civil date in the city's zone, walking dates rather than adding hours,
// so a 23 or 25 hour day plans right. A notification's title and body are the contract's TEMPLATES,
// or what an admin set over them, "Dawn prayer coming up" over "{countdown} left ({time})": every field
// is filled as it is planned but `{countdown}`, which `fillCountdown` writes as it is sent, so it
// is true however late the send. It never names the person or the city, since Apple and Google
// can read it.
import { addCalendarDays, dateAt, fastingMonth, prayerSchedule } from "@ws/practices";
import type { FastingMonth } from "../_shared/contract/index.ts";
import {
  ANNOUNCEMENT_FRESH_HOURS,
  type Announcement,
  CALCULATION_VERSION,
  DAY_AFTER_DAWN,
  type DeviceKind,
  FAST_LEAD,
  fillFields,
  inAudience,
  MESSAGE_FRESH_HOURS,
  type NotificationPayload,
  type NotifySettings,
  type PersonalMessage,
  PRAYER_EVENTS,
  type PracticePlace,
  type PrayerEvent,
  type Stream,
  streamByKey,
  streamForEvent,
  type TemplatePart,
  type TemplateRows,
  templateText,
} from "../_shared/contract/index.ts";

/** Bumped when what a plan makes changes, so every device is planned again. */
export const PLAN_VERSION = `9/${CALCULATION_VERSION}`;

/** The day's words, the same for everyone (written ahead by `pnpm db ai:write today`). */
export interface DayWords {
  date: string;
  theme: string;
  /** "2:255" */
  verseKey: string;
  verseText: string;
}

export interface Planned {
  stream: string;
  key: string;
  due_at: string;
  expires_at: string;
  payload: NotificationPayload;
  /** The event itself, which a lead puts the delivery before; never stored. */
  at?: string;
}

export interface PlanInput {
  settings: NotifySettings;
  place: PracticePlace | null;
  hour12: boolean;
  locale: string | null;
  now: Date;
  days: DayWords[];
  /** The titles and bodies an admin set over the code's defaults (`notification_templates`). */
  templates?: TemplateRows;
  /** Announcements published within ANNOUNCEMENT_FRESH_HOURS and not withdrawn. */
  announcements?: readonly Announcement[];
  /** Messages for one person written within MESSAGE_FRESH_HOURS; a device takes its owner's. */
  messages?: readonly PersonalMessage[];
  /** Whose device it is and what kind, for an announcement's audience. */
  reader?: {
    user?: string | null;
    member: boolean;
    role: string | null;
    kind: DeviceKind;
    /** When the device became its owner's: a message written before then is not planned for it. */
    since?: string | null;
    /** The app's version as the device reported it, for an announcement's versions. */
    version?: string | null;
  };
  /** The month of fasting at a place, shared across a pass's devices (`fastingMemo`). */
  fasting?: FastingAt;
}

export type FastingAt = (place: PracticePlace, now: Date) => FastingMonth | null;

/**
 * `fastingMonth`, worked out once per place and local date for a pass: it takes some 20 ms, and a
 * pass plans every device each quarter hour.
 */
export function fastingMemo(): FastingAt {
  const months = new Map<string, FastingMonth | null>();
  return (place, now) => {
    const key = `${place.latitude},${place.longitude},${place.timeZone},${dateAt(now, place.timeZone)}`;
    if (!months.has(key)) months.set(key, fastingMonth(place, now));
    return months.get(key) ?? null;
  };
}

const MINUTE = 60_000;

/**
 * "5:05 AM", or "05:05" on a 24 hour clock, on the city's clock in the device's language; on the
 * hour a twelve-hour clock leaves its minutes out, "5 AM", as the site and the app say a time.
 */
export function clock(at: string, zone: string, locale: string | null, hour12: boolean): string {
  const format = (tag: string | undefined) =>
    new Intl.DateTimeFormat(tag, { timeZone: zone, hour: "numeric", minute: "2-digit", hour12 });
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = format(locale ?? "en-US").formatToParts(new Date(at));
  } catch {
    parts = format("en-US").formatToParts(new Date(at));
  }
  const minute = parts.findIndex((p) => p.type === "minute");
  const onHour =
    minute > 0 && parts[minute]?.value === "00" && parts.some((p) => p.type === "dayPeriod");
  return (
    parts
      .filter((_, i) => !onHour || (i !== minute && i !== minute - 1))
      .map((p) => p.value)
      .join("")
      // As `format` sets it: parts keep the narrow space before AM and PM that it sets as a space.
      .replace(/\u202f/g, " ")
  );
}

/** Whether a civil date ("2026-10-16") is a Friday. */
const isFriday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay() === 5;

const PRAYER_PATH = "/practices/prayer-times";
const FASTING_PATH = "/practices/fasting";
const DAILY_PATH = "/quran/daily";

function item(
  stream: Stream,
  date: string,
  due: number,
  payload: Omit<NotificationPayload, "stream" | "key">,
  at?: string,
): Planned {
  const key = `${stream.key}:${date}`;
  return {
    stream: stream.key,
    key,
    due_at: new Date(due).toISOString(),
    expires_at: new Date(due + stream.window * MINUTE).toISOString(),
    payload: { stream: stream.key, key, ...payload },
    ...(at ? { at } : {}),
  };
}

/**
 * Every delivery from now (a minute back, so one just due is kept) to the end of tomorrow on the
 * city's clock, for the streams turned on. Without a city nothing is planned: the prayers, the
 * fast and the day's words are all read on its clock.
 */
export function plan(input: PlanInput): Planned[] {
  const sound = input.settings.sound;
  const planned = planDeliveries(input);
  return sound ? planned.map((p) => ({ ...p, payload: { ...p.payload, sound } })) : planned;
}

/** The deliveries `plan` stamps with the person's sound. */
function planDeliveries(input: PlanInput): Planned[] {
  const { settings, place, now } = input;
  // Announcements and messages need no city: one is due as it was written, wherever the device is.
  const news = [...announced(input), ...messaged(input)];
  if (!place) return news;
  const zone = place.timeZone;
  const at = (iso: string) => clock(iso, zone, input.locale, input.hour12);
  const on = (key: string) => settings.streams[key] === true;
  const text = (stream: string, part: TemplatePart, values: Record<string, string | number>) =>
    templateText(stream, part, input.templates ?? {}, values);
  const today = dateAt(now, zone);
  const from = now.getTime() - MINUTE;
  // Yesterday too, for the evening before a first fast that falls tomorrow.
  const schedule = prayerSchedule({
    ...place,
    date: addCalendarDays(today, -1),
    days: 3,
    midpoint: settings.midpoint,
  });
  const tomorrow = addCalendarDays(today, 1);
  const out: Planned[] = [];
  // From now to the end of tomorrow, by the city's calendar date each delivery belongs to.
  // A countdown to an event: its time filled now, `{countdown}` as it is sent.
  const timed = (
    stream: string,
    event: string,
    path: string,
    values: Record<string, number> = {},
  ) => {
    const filled = { time: at(event), ...values };
    // Friday is the event's own date at the city, never the server's or the send's.
    const friday = isFriday(dateAt(new Date(event), zone));
    const greeting = friday ? text(stream, "friday_greeting", filled) : "";
    const greet = (title: string) => (greeting ? `${greeting} ${title}` : title);
    const dueTitle = text(stream, "due_title", filled);
    return {
      title: greet(text(stream, "title", filled)),
      body: text(stream, "body", filled),
      due: text(stream, "due", filled),
      ...(dueTitle ? { dueTitle: greet(dueTitle) } : {}),
      path,
      at: event,
    };
  };
  const keep = (p: Planned) => {
    const date = p.key.slice(p.key.indexOf(":") + 1);
    if (Date.parse(p.due_at) >= from && date >= today && date <= tomorrow) out.push(p);
  };

  for (const day of schedule.days.slice(1)) {
    for (const event of PRAYER_EVENTS as readonly PrayerEvent[]) {
      const stream = streamForEvent(event);
      const time = day.times[event];
      if (!stream || !time || !on(stream.key)) continue;
      const due = Date.parse(time) - settings.lead * MINUTE;
      keep(item(stream, day.date, due, timed(stream.key, time, PRAYER_PATH), time));
    }
  }

  const month = (input.fasting ?? fastingMonth)(place, now);
  if (month) {
    const of = month.days.length;
    for (const [index, day] of month.days.entries()) {
      if (day.date < today || day.date > tomorrow) continue;
      const begin = streamByKey("fasting.begin");
      const end = streamByKey("fasting.break");
      const count = { day: index + 1, days: of };
      if (begin && day.dawn && on(begin.key))
        keep(
          item(
            begin,
            day.date,
            Date.parse(day.dawn) - FAST_LEAD * MINUTE,
            timed(begin.key, day.dawn, FASTING_PATH, count),
            day.dawn,
          ),
        );
      if (end && day.sunset && on(end.key))
        keep(
          item(
            end,
            day.date,
            Date.parse(day.sunset),
            timed(end.key, day.sunset, FASTING_PATH, count),
            day.sunset,
          ),
        );
    }
    const eve = addCalendarDays(month.first, -1);
    const eveSunset = schedule.days.find((d) => d.date === eve)?.times.sunset;
    const first = month.days[0];
    const opening = streamByKey("fasting.month");
    if (opening && eveSunset && first?.dawn && on(opening.key))
      keep(
        item(
          opening,
          eve,
          Date.parse(eveSunset),
          timed(opening.key, first.dawn, FASTING_PATH),
          first.dawn,
        ),
      );
    const destinySunset = month.days.find((d) => d.date === month.nightOfDestiny)?.sunset;
    const destiny = streamByKey("fasting.destiny");
    if (destiny && destinySunset && on(destiny.key))
      keep(
        item(
          destiny,
          month.nightOfDestiny,
          Date.parse(destinySunset),
          timed(destiny.key, destinySunset, FASTING_PATH),
          destinySunset,
        ),
      );
  }

  for (const day of schedule.days.slice(1)) {
    const words = input.days.find((d) => d.date === day.date);
    // After dawn, or sunrise where no dawn is worked out; at noon in a polar day or night, when
    // neither is.
    const dawn = day.times.dawn ?? day.times.sunrise;
    const after = dawn
      ? Date.parse(dawn) + DAY_AFTER_DAWN * MINUTE
      : day.times.noon
        ? Date.parse(day.times.noon)
        : null;
    if (!words || after === null) continue;
    const verse = streamByKey("day.verse");
    // The verse as its template says: the day's title over the verse itself.
    const values = { verse: words.verseText, key: words.verseKey, theme: words.theme };
    if (verse && on(verse.key))
      keep(
        item(verse, day.date, after, {
          title: text(verse.key, "title", values),
          body: text(verse.key, "body", values),
          // The day's title over its verse, opening the day.
          path: DAILY_PATH,
        }),
      );
  }
  return [...out, ...news].sort((a, b) => a.due_at.localeCompare(b.due_at));
}

/**
 * Each fresh announcement whose audience takes the device, for a device with Announcements on, due
 * as it was published. A tap opens its call to action, whose words are the button where a
 * platform shows one.
 */
function announced(input: PlanInput): Planned[] {
  const stream = streamByKey("announcements");
  if (!stream || input.settings.streams[stream.key] !== true) return [];
  const fresh = input.now.getTime() - ANNOUNCEMENT_FRESH_HOURS * 3600_000;
  const reader = input.reader ?? { member: false, role: null, kind: "web" as const };
  const target = { ...reader, zone: input.place?.timeZone ?? null };
  return (input.announcements ?? []).flatMap((a) => {
    const due = Date.parse(a.published_at);
    if (!(due >= fresh) || !inAudience(a.audience, target)) return [];
    const key = `${stream.key}:${a.id}`;
    return [
      {
        stream: stream.key,
        key,
        due_at: new Date(due).toISOString(),
        expires_at: new Date(due + stream.window * MINUTE).toISOString(),
        payload: {
          stream: stream.key,
          key,
          title: a.title,
          body: a.body,
          path: a.action_href,
          ...(a.action_label && a.action_href ? { action: a.action_label } : {}),
        },
      },
    ];
  });
}

/**
 * Each fresh message for the device's owner, on its stream where that stream is on, due as it was
 * written. A tap opens its page. A guest's device has no owner and takes none, and a device that
 * became its owner's after a message was written does not take that one: signing in again, or a
 * new build's row, never replays the day's news.
 */
function messaged(input: PlanInput): Planned[] {
  const owner = input.reader?.user;
  if (!owner) return [];
  const since = input.reader?.since ? Date.parse(input.reader.since) : Number.NEGATIVE_INFINITY;
  const fresh = Math.max(input.now.getTime() - MESSAGE_FRESH_HOURS * 3600_000, since);
  return (input.messages ?? []).flatMap((m) => {
    const stream = streamByKey(m.stream);
    const due = Date.parse(m.created_at);
    if (!stream || m.user_id !== owner || input.settings.streams[stream.key] !== true) return [];
    if (!(due >= fresh)) return [];
    const key = `${stream.key}:${m.id}`;
    return [
      {
        stream: stream.key,
        key,
        due_at: new Date(due).toISOString(),
        expires_at: new Date(due + stream.window * MINUTE).toISOString(),
        payload: { stream: stream.key, key, title: m.title, body: m.body, path: m.path },
      },
    ];
  });
}

/**
 * How far ahead a device's deliveries are written down: the next hour of the plan. The worker
 * replans each device every `PLAN_EVERY_MINUTES`, so a delivery is a row at least 45 minutes
 * before it is due, and a change to a city or a switch is never long in reaching the rows.
 */
export const PLAN_HORIZON_MINUTES = 60;
export const PLAN_EVERY_MINUTES = 15;

/** The deliveries of a plan due within the horizon, the ones written down now. */
export function withinHorizon(planned: Planned[], now: Date): Planned[] {
  const end = now.getTime() + PLAN_HORIZON_MINUTES * 60_000;
  return planned.filter((p) => Date.parse(p.due_at) < end);
}

/**
 * The end of the span a plan is worked out over: the end of tomorrow on the city's clock. A pending
 * delivery up to it that the plan's next hour lacks is cancelled, so the span is cleared as the
 * hour is written.
 */
export function planUntil(place: PracticePlace | null, now: Date): Date {
  if (!place) return now;
  const after = addCalendarDays(dateAt(now, place.timeZone), 2);
  const schedule = prayerSchedule({ ...place, date: after });
  // Solar noon of the day after tomorrow is past the end of tomorrow in every zone.
  return new Date(schedule.days[0]?.times.noon ?? now.getTime() + 48 * 3600_000);
}

/** How long until an instant: "10m", "3h 4m", or "118 days" when it is days away. */
export function until(at: string, now: Date): string {
  const minutes = Math.max(1, Math.round((Date.parse(at) - now.getTime()) / 60000));
  if (minutes >= 48 * 60) return `${Math.round(minutes / 1440)} days`;
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

/**
 * A payload as it is sent: `{countdown}` in its title and body becomes how long until its event
 * ("10m"), and once the event is due the body is its If due ("Now (12:11 PM)") and the title its
 * title if due, where it has one ("Noon prayer begins"). One without an event is sent as it was
 * planned.
 */
export function fillCountdown(payload: NotificationPayload, now: Date): NotificationPayload {
  const { due, dueTitle, ...sent } = payload;
  if (!sent.at) return sent;
  const countdown = { countdown: until(sent.at, now) };
  const isDue = Date.parse(sent.at) - now.getTime() < 30_000;
  return {
    ...sent,
    title: isDue && dueTitle ? dueTitle : fillFields(sent.title, countdown),
    body: isDue && due ? due : fillFields(sent.body, countdown),
  };
}

/**
 * A test, sent now as the next delivery of its kind will arrive, led by how long until it: a
 * group (`prayer`, `fasting`) takes whichever of its streams comes next, all of them counted on
 * and at no lead, so the time is the event's own. A fast that is months away is found by planning
 * from the eve of its month. Null when the kind needs what the device does not have (a city).
 */
export function testPayload(kind: string, input: PlanInput): NotificationPayload | null {
  // Sunrise is not a prayer, and its key (`sunrise`) keeps it out of the next prayer.
  const mine = (key: string) => key === kind || key.startsWith(`${kind}.`);
  const streams = Object.fromEntries(Object.keys(input.settings.streams).map((k) => [k, mine(k)]));
  const settings = { ...input.settings, streams, lead: 0 };
  const first = (now: Date) => plan({ ...input, settings, now }).find((p) => mine(p.stream));
  let next = first(input.now);
  if (!next && kind.startsWith("fasting") && input.place) {
    // Months away: plan from the day before its eve, then from the day before the Night of
    // Destiny, each at noon UTC so the city's date is that day in every zone that matters.
    const month = (input.fasting ?? fastingMonth)(input.place, input.now);
    const near = (date: string) => new Date(Date.parse(`${date}T12:00:00Z`) - 86400_000);
    if (month)
      next = first(near(addCalendarDays(month.first, -1))) ?? first(near(month.nightOfDestiny));
  }
  if (!next) return null;
  return { ...next.payload, test: true };
}
