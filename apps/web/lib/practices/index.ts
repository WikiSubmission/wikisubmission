import type { Row } from "@ws/db";
import {
  type FastingDay,
  type FastingMonth,
  PRAYER_LABELS,
  PRAYERS,
  type PracticePlace,
  type PrayerEvent,
} from "@ws/db/contract";
import {
  addCalendarDays,
  dateAt,
  daysBetween,
  fastingMonth,
  prayerNow,
  prayerSchedule,
} from "@ws/practices";
import { timeOfDay } from "../format.ts";

export { PRAYER_LABELS };

/**
 * The day in a zone, as `YYYY-MM-DD`, for the verse of the day: the day notifications send it
 * for. A zone that is missing or not one the clock knows is UTC.
 */
export function dayIn(zone: string | null | undefined, now = new Date()): string {
  if (zone)
    try {
      return dateAt(now, zone);
    } catch {
      // Not a zone; UTC stands.
    }
  return now.toISOString().slice(0, 10);
}

/** Where a reader without an account keeps their city, in this browser alone. */
export const PRACTICE_STORE = "ws.practices.city";

/** The prayers' stream by email (`EMAIL_STREAMS`), the one Practices switches on the web. */
export const PRAYER_EMAIL = "email.prayer";
/** Where a reader without an account keeps the afternoon at the midpoint, in this browser alone. */
export const MIDPOINT_STORE = "ws.practices.midpoint";

/**
 * The prayer direction's method once the reader picks one (`QiblaMethod`), in this browser alone,
 * under the key the app keeps it by; until then the city decides.
 */
export const QIBLA_STORE = "ws.qibla.method";
/**
 * Whether the city follows this browser's location, kept as when it was last taken (an ISO time),
 * and when a look was last made (milliseconds), so Practices looks at most every five minutes.
 */
export const FOLLOW_STORE = "ws.practices.follows";
export const FOLLOW_CHECKED_STORE = "ws.practices.followChecked";

/** Kilometers between two points on the earth, along its surface. */
export function kilometersBetween(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(r(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(r(a.latitude)) *
      Math.cos(r(b.latitude)) *
      Math.sin(r(b.longitude - a.longitude) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * When the location last set the city, said loosely as the app says it (`locatedPhrase`):
 * "updated recently" within the hour, "updated today", "updated yesterday", else "updated a while
 * ago", on this device's own calendar.
 */
export function locatedPhrase(at: Date, now = new Date()): string {
  if (now.getTime() - at.getTime() < 3600_000) return "updated recently";
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(now) - day(at)) / 86400_000);
  if (days === 0) return "updated today";
  if (days === 1) return "updated yesterday";
  return "updated a while ago";
}

/**
 * The reader's city as their times are worked out for it: with the afternoon at the midpoint where
 * they chose it (`MIDPOINT_PREFERENCE`), which the calculation reads from the place it is given, so
 * every view of the reader's times follows the choice.
 */
export type ReaderCity = PracticePlace & { midpoint?: boolean };

export const placeFromRow = (row: Row<"practice_places">): PracticePlace => ({
  label: row.label,
  latitude: row.latitude,
  longitude: row.longitude,
  timeZone: row.time_zone,
});

export const samePlace = (a: PracticePlace | null, b: PracticePlace | null) =>
  !!a &&
  !!b &&
  a.label === b.label &&
  a.latitude === b.latitude &&
  a.longitude === b.longitude &&
  a.timeZone === b.timeZone;

/** A time of day on the city's clock, as "5:04 AM", "12 PM" on the hour (`timeOfDay`). */
export function clockAt(at: string | null, zone: string): string {
  return at ? timeOfDay(new Date(at), { timeZone: zone }) : "Unavailable";
}

/**
 * A span of time to the minute, as "5h 18m" or "18m", never less than a minute; a whole hour
 * drops its minutes ("1h"), as a time on the hour does.
 */
function span(ms: number): string {
  const minutes = Math.max(1, Math.round(Math.abs(ms) / 60000));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${minutes}m`;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

/** How long until an instant, as "5h 18m". */
export const timeUntil = (at: string, now: Date) => span(Date.parse(at) - now.getTime());

/** How long since an instant, as "4h 25m". */
export const timeSince = (at: string, now: Date) => span(now.getTime() - Date.parse(at));

/** A calendar day with its year, as "Wednesday, February 18, 2026", for a date not this week. */
export const WITH_YEAR: Intl.DateTimeFormatOptions = {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
};

/** A calendar day, as "Wednesday, February 18", with the options given. */
export function dayLabel(
  date: string,
  options: Intl.DateTimeFormatOptions = { weekday: "long", month: "long", day: "numeric" },
): string {
  return new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(
    new Date(`${date}T12:00:00Z`),
  );
}

/** The short name of the city's clock on a day, as "MST", when it differs from the device's. */
export function zoneNote(zone: string, date: string): string | null {
  const name = (z: string | undefined) =>
    new Intl.DateTimeFormat("en-US", { timeZone: z, timeZoneName: "short" })
      .formatToParts(new Date(`${date}T12:00:00Z`))
      .find((part) => part.type === "timeZoneName")?.value ?? null;
  const city = name(zone);
  return city && city !== name(undefined) ? city : null;
}

/**
 * One day's prayers at the city and its sunrise, and, when the day is today, where it stands: the
 * event whose time it is (a prayer, or sunrise until noon; before dawn, last night's prayer) and
 * the next prayer.
 */
export function prayerDay(place: Omit<PracticePlace, "label">, now: Date, on?: string) {
  const today = dateAt(now, place.timeZone);
  const date = on ?? today;
  const window = prayerSchedule({ ...place, date: addCalendarDays(today, -1), days: 3 });
  const { current, next } = prayerNow(window, now);
  const day = date === today ? window.days[1] : prayerSchedule({ ...place, date }).days[0];
  const times = day?.times;
  // Sunrise ends the dawn prayer's time, so while it is dawn the moment ahead is sunrise.
  const sunrise = window.days[1]?.times.sunrise ?? null;
  const upcoming =
    date === today && current?.event === "dawn" && sunrise && Date.parse(sunrise) > now.getTime()
      ? { event: "sunrise" as PrayerEvent, at: sunrise }
      : next;
  return {
    date,
    today: date === today,
    rows: PRAYERS.map((prayer) => ({ event: prayer as PrayerEvent, at: times?.[prayer] ?? null })),
    sunrise: times?.sunrise ?? null,
    /** The event whose time it is, last night's prayer before dawn included; null on another day. */
    current: date === today ? current : null,
    next: next ? { ...next, tomorrow: dateAt(new Date(next.at), place.timeZone) !== today } : null,
    /** The moment the present one runs to: sunrise while it is dawn, else the next prayer. */
    upcoming: upcoming ? { event: upcoming.event, at: upcoming.at } : null,
  };
}

export type FastingNow =
  | { kind: "before"; days: number }
  | { kind: "fasting"; day: number; of: number; today: FastingDay; phase: "before-dawn" | "fast" }
  | { kind: "broken"; day: number; of: number; tomorrow: FastingDay | null };

/** Where today stands in the month: days to go, or which fast it is and where in the day. */
export function fastingNow(month: FastingMonth, zone: string, now: Date): FastingNow {
  const today = dateAt(now, zone);
  if (today < month.first) return { kind: "before", days: daysBetween(today, month.first) };
  const index = daysBetween(month.first, today);
  const day = month.days[index];
  const of = month.days.length;
  if (!day) return { kind: "before", days: 0 };
  const at = now.getTime();
  if (day.sunset && at >= Date.parse(day.sunset))
    return { kind: "broken", day: index + 1, of, tomorrow: month.days[index + 1] ?? null };
  return {
    kind: "fasting",
    day: index + 1,
    of,
    today: day,
    phase: day.dawn && at < Date.parse(day.dawn) ? "before-dawn" : "fast",
  };
}

/** How long a day's fast lasts, dawn to sunset, as "13h 2m". */
export function fastLength(day: FastingDay): string | null {
  return day.dawn && day.sunset ? span(Date.parse(day.sunset) - Date.parse(day.dawn)) : null;
}

/** The city's clock now, with its zone's full name: "6:50 PM (Pacific Standard Time)". */
function cityClock(zone: string, now: Date): string {
  const clock = timeOfDay(now, { timeZone: zone });
  const name = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "long" })
    .formatToParts(now)
    .find((p) => p.type === "timeZoneName")?.value;
  return name ? `${clock} (${name})` : clock;
}

/** The city's clock's short name at a moment: "PDT", or "GMT+3" where it has no letters. */
export const zoneShort = (zone: string, now: Date): string =>
  new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "short" })
    .formatToParts(now)
    .find((p) => p.type === "timeZoneName")?.value ?? zone;

/** The city's clock's name for a span that may cross a change of clocks: "Pacific Time". */
export const zoneGeneric = (zone: string, now: Date): string =>
  new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longGeneric" })
    .formatToParts(now)
    .find((p) => p.type === "timeZoneName")?.value ?? zone;

/** A place's name split as a head sets it: "Denver" over "CO, USA"; a name without a comma alone. */
export function placeName(label: string): { city: string; region: string | null } {
  const at = label.indexOf(",");
  if (at < 0) return { city: label.trim(), region: null };
  const region = label.slice(at + 1).trim();
  return { city: label.slice(0, at).trim(), region: region || null };
}

/** A zone's distance from UTC at a moment, in minutes: -420 for Denver in winter. */
export function zoneOffset(zone: string, now: Date): number {
  const name =
    new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" })
      .formatToParts(now)
      .find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const match = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(name);
  if (!match) return 0;
  const minutes = Number(match[2]) * 60 + Number(match[3] ?? 0);
  return match[1] === "-" ? -minutes : minutes;
}

/**
 * How a place's clock stands to the reader's at a moment: "Same time as you", "1 hour ahead of
 * you", "2 hours behind you", and a part hour in the times' short form, "5h 30m ahead of you" or
 * "30m behind you". The app says it the same.
 */
export function clockGap(zone: string, yours: string, now: Date): string {
  const gap = zoneOffset(zone, now) - zoneOffset(yours, now);
  if (gap === 0) return "Same time as you";
  const whole = Math.abs(gap);
  const hours = Math.floor(whole / 60);
  const minutes = whole % 60;
  const amount = !minutes
    ? `${hours} ${hours === 1 ? "hour" : "hours"}`
    : hours
      ? `${hours}h ${minutes}m`
      : `${minutes}m`;
  return `${amount} ${gap > 0 ? "ahead of" : "behind"} you`;
}

/** A place's clock now with its zone's name, as "11:11 AM, Mountain Time". */
export const placeClock = (zone: string, now: Date): string =>
  `${clockAt(now.toISOString(), zone)}, ${zoneGeneric(zone, now)}`;

/**
 * How long from one day to a later one as a person says it: "12 days" within a month, else
 * "3 months, 8 days" or "1 month", counted by the calendar's months, as the app counts the wait for
 * the month of fasting (`CalendarDay.span`).
 */
export function waitBetween(from: string, to: string): string {
  const count = (n: number, one: string) => (n === 1 ? `1 ${one}` : `${n} ${one}s`);
  const days = daysBetween(from, to);
  if (days <= 31) return count(days, "day");
  const [fy = 0, fm = 1, fd = 1] = from.split("-").map(Number);
  const [ty = 0, tm = 1] = to.split("-").map(Number);
  // A month on from a day the next month lacks (the 31st) lands on its last day, as a calendar does.
  const monthsOn = (n: number) => {
    const last = new Date(Date.UTC(fy, fm - 1 + n + 1, 0)).getUTCDate();
    return new Date(Date.UTC(fy, fm - 1 + n, Math.min(fd, last))).toISOString().slice(0, 10);
  };
  let months = (ty - fy) * 12 + (tm - fm);
  if (monthsOn(months) > to) months -= 1;
  const rest = daysBetween(monthsOn(months), to);
  return rest > 0 ? `${count(months, "month")}, ${count(rest, "day")}` : count(months, "month");
}

/** The device's clock, for when a reading was taken: "3:18 PM", "3 PM" on the hour. */
export const deviceClock = { format: (at: Date) => timeOfDay(at) };

/**
 * Where the day stands and what comes next, as the app's Practices head and widget say it: "It's
 * noon." (or "The sun is up." between sunrise and noon), then "Afternoon in 2h 5m."; at dawn,
 * "Sunrise in 45m.", since sunrise ends the dawn prayer's time (`upcoming`).
 */
export function standing(
  day: Pick<ReturnType<typeof prayerDay>, "current" | "upcoming">,
  now: Date,
): { lead: string; rest: string } | null {
  const ahead = day.upcoming;
  if (!ahead) return null;
  const lead =
    day.current && day.current.event !== "sunrise"
      ? `It's ${PRAYER_LABELS[day.current.event].toLowerCase()}.`
      : "The sun is up.";
  return { lead, rest: `${PRAYER_LABELS[ahead.event]} in ${timeUntil(ahead.at, now)}.` };
}

/**
 * Where the practices stand at the city at a moment, in a line each: the prayers as the app's
 * head says them ("It's noon. Afternoon in 2h 5m."), and where the month of fasting stands. The
 * profile's glance and the Practices pages' Fasting card both say it this way.
 */
export function practicesGlance(city: PracticePlace, now: Date) {
  const zone = city.timeZone;
  const line = standing(prayerDay(city, now), now);
  const month = fastingMonth(city, now);
  const state = month ? fastingNow(month, zone, now) : null;
  const fasting =
    !month || !state
      ? null
      : state.kind === "before"
        ? `The month of fasting begins ${dayLabel(month.first, WITH_YEAR)}, in ${state.days === 1 ? "a day" : waitBetween(addCalendarDays(month.first, -state.days), month.first)}.`
        : state.kind === "fasting" && state.phase === "before-dawn" && state.today.dawn
          ? `Day ${state.day} of ${state.of} of the fast. It begins at dawn, ${clockAt(state.today.dawn, zone)}.`
          : state.kind === "fasting" && state.today.sunset
            ? `Day ${state.day} of ${state.of} of the fast. It breaks at sunset, ${clockAt(state.today.sunset, zone)}, in ${timeUntil(state.today.sunset, now)}.`
            : `Day ${state.day} of ${state.of} of the fast.`;
  return {
    time: cityClock(zone, now),
    prayer: line ? `${line.lead} ${line.rest}` : null,
    fasting,
    at: now,
  };
}
