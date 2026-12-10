import { addCalendarDays, dateAt, daysBetween, prayerSchedule } from "@ws/practices";

/** The days a meetup may fall on, Sunday first as the database counts them. */
export const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

/**
 * A time as the database keeps it ("13:30:00") in the twelve-hour form a page says it ("1:30 PM"),
 * on the hour without its minutes ("1 PM"), as every time is said (`timeOfDay`).
 */
export function clock(t: string | null | undefined): string {
  if (!t) return "";
  const [h = "0", m = "00"] = t.split(":");
  const hour = Number(h);
  const suffix = hour >= 12 ? "PM" : "AM";
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve}${m === "00" ? "" : `:${m}`} ${suffix}`;
}

/**
 * How a gathering repeats, as the database keeps it, with the words the dashboard offers: one
 * word each, so the five stand whole in a dialog's width, where the longer "Every other week"
 * pushed the last out of sight. The schedule itself still reads "Every other Tuesday".
 */
export const REPEATS = [
  { value: "once", label: "Once" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "fortnightly", label: "Biweekly" },
  { value: "monthly", label: "Monthly" },
] as const;
export type Repeat = (typeof REPEATS)[number]["value"];
export const isRepeat = (r: string): r is Repeat => REPEATS.some((x) => x.value === r);

/**
 * Gatherings in the order a page sets them: the daily first, then the weekly, every other week,
 * monthly, then the single dates, each in the order it came (by day and time, or by date).
 */
const REPEAT_RANK: Record<string, number> = {
  daily: 0,
  weekly: 1,
  fortnightly: 2,
  monthly: 3,
  once: 4,
};
export const byRepeat = (a: Pick<Schedule, "repeat">, b: Pick<Schedule, "repeat">) =>
  (REPEAT_RANK[a.repeat] ?? 0) - (REPEAT_RANK[b.repeat] ?? 0);

/**
 * Gatherings in the order their community set by dragging (`position`, from 1), and among those
 * never placed (every one at 0 until a reorder) in the order a page sets them (`byRepeat`).
 */
export const byOrder = (
  a: Pick<Schedule, "repeat"> & { position: number },
  b: Pick<Schedule, "repeat"> & { position: number },
) => a.position - b.position || byRepeat(a, b);

/** Which of a month's weekdays a monthly gathering falls on: the first to the fourth, or the last. */
export const NTHS = [
  { value: 1, label: "First" },
  { value: 2, label: "Second" },
  { value: 3, label: "Third" },
  { value: 4, label: "Fourth" },
  { value: -1, label: "Last" },
] as const;

/** When a gathering falls, as the database keeps it. */
export interface Schedule {
  repeat: string;
  weekday: number;
  on_date: string | null;
  nth: number | null;
  from_date: string | null;
}

/**
 * The events of the sun a gathering's start may be counted from, as the database keeps them, with
 * the words the dashboard offers.
 */
export const SUNS = [
  { value: "sunrise", label: "Sunrise" },
  { value: "sunset", label: "Sunset" },
] as const;
export type Sun = (typeof SUNS)[number]["value"];
export const isSun = (s: string | null | undefined): s is Sun => SUNS.some((x) => x.value === s);

/** The furthest a start may stand from its event of the sun, in minutes, either way. */
export const SUN_OFFSET_MAX = 360;

/** A gathering as the short forms need it: its name, its kind for a row without one, and when. */
export interface Gathering extends Schedule {
  name: string;
  kind: string;
  /**
   * Its start on the community's clock; for a start by the sun, the time that came to on the day
   * it was saved, which a reader with the place works out afresh for each day (`sunStart`).
   */
  starts_at: string;
  ends_at: string | null;
  /** The event of the sun its start is counted from, where it is, and the minutes from it. */
  sun?: string | null;
  sun_offset?: number | null;
}

/** Today's date in UTC, for a reader with no community clock to count by. */
const todayUtc = () => new Date().toISOString().slice(0, 10);

const noon = (date: string) => {
  const [y = 0, m = 1, d = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
};

/**
 * A date as the database keeps it ("2026-12-05") said as a day, "Saturday, December 5", with its
 * year where it is not `today`'s: "Saturday, January 9, 2027".
 */
export function dateWords(date: string, today = todayUtc()): string {
  return noon(date).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
    timeZone: "UTC",
  });
}

/** A date without its weekday, "November 17", with its year where it is not `today`'s. */
function monthDay(date: string, today: string): string {
  return noon(date).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
    timeZone: "UTC",
  });
}

/**
 * When a gathering falls, in words: "Saturday, December 5" for one date; "Every day"; "Every
 * Friday"; "Every other Tuesday"; "First Saturday of the month", "Last Sunday of the month". A repeat that
 * begins after `today` says so, "Every other Tuesday from November 17".
 */
export function scheduleWords(s: Schedule, today = todayUtc()): string {
  const day = WEEKDAYS[s.weekday] ?? "";
  if (s.repeat === "once" && s.on_date) return dateWords(s.on_date, today);
  const words =
    s.repeat === "daily"
      ? "Every day"
      : s.repeat === "fortnightly"
        ? `Every other ${day}`
        : s.repeat === "monthly"
          ? `${NTHS.find((n) => n.value === s.nth)?.label ?? "Every"} ${day} of the month`
          : `Every ${day}`;
  return s.from_date && s.from_date > today
    ? `${words} from ${monthDay(s.from_date, today)}`
    : words;
}

/**
 * What a gathering is called: its own name, else, for a row from before names, its kind's: the
 * Friday prayer by its kind's title, a gathering on another day by that day ("Sunday gathering"),
 * anything else as its kind is titled ("Event").
 */
export function gatheringName(
  g: Pick<Gathering, "name" | "kind" | "weekday">,
  kindTitle: string,
): string {
  if (g.name) return g.name;
  if (g.kind === "gathering") return `${WEEKDAYS[g.weekday] ?? ""} gathering`;
  return kindTitle;
}

const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;

/**
 * A start counted from the sun, in words: "1 hour before sunrise", "30 minutes after sunset",
 * "1 hour 15 minutes before sunset", and "At sunrise" with no minutes from it.
 */
export function sunWords(sun: string, offset: number): string {
  if (!offset) return `At ${sun}`;
  const minutes = Math.abs(offset);
  const span = [
    minutes >= 60 ? count(Math.floor(minutes / 60), "hour") : "",
    minutes % 60 ? count(minutes % 60, "minute") : "",
  ]
    .filter(Boolean)
    .join(" ");
  return `${span} ${offset < 0 ? "before" : "after"} ${sun}`;
}

type Timed = Pick<Gathering, "starts_at" | "ends_at" | "sun" | "sun_offset">;

/** When a gathering starts: its time on the clock, "1 PM", or its place by the sun (`sunWords`). */
export const startWords = (g: Omit<Timed, "ends_at">): string =>
  g.sun ? sunWords(g.sun, g.sun_offset ?? 0) : clock(g.starts_at);

/**
 * The times a gathering runs: "12 PM", or "12 PM to 1 PM" with an end; one that starts by the sun
 * says that alone, "1 hour before sunrise", since its time on the clock moves with the days.
 */
export const times = (g: Timed): string =>
  g.sun || !g.ends_at ? startWords(g) : `${clock(g.starts_at)} to ${clock(g.ends_at)}`;

/** Words joined as a list: "12:00 PM and 1:00 PM", "noon, one and three". */
export const listed = (words: readonly string[]): string =>
  words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : (words[0] ?? "");

/** What makes gatherings one on a page: the same name falling the same way. */
const sameKey = (g: Gathering) =>
  [
    (g.name || g.kind).toLowerCase(),
    g.repeat,
    // A daily gathering falls on no one day, so its sittings are one whatever day each row keeps.
    g.repeat === "daily" ? "" : g.weekday,
    g.on_date ?? "",
    g.nth ?? "",
    g.from_date ?? "",
  ].join("|");

/**
 * The gatherings as a page sets them: those with one name that fall the same way as one group,
 * in the order they come, so a community whose Friday prayer is at noon and at one, at one place
 * or two, is one name with every time beneath.
 */
export function gatheringGroups<T extends Gathering>(gatherings: readonly T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const g of gatherings) {
    const key = sameKey(g);
    const group = groups.get(key);
    if (group) group.push(g);
    else groups.set(key, [g]);
  }
  return [...groups.values()];
}

/**
 * When a community meets, in a line for a tile: its first repeating gathering's schedule with
 * its times, "Every Friday, 1:00 PM to 3:00 PM", or with every start where others fall the same
 * way, "Every Friday, 12:00 PM and 1:00 PM"; nothing where it only has gatherings on one date.
 */
export function meetsAll(gatherings: ReadonlyArray<Gathering>, today = todayUtc()): string {
  const repeating = gatherings.filter((g) => g.repeat !== "once");
  const [first] = repeating;
  if (!first) return "";
  const words = scheduleWords(first, today);
  const same = repeating.filter((g) => scheduleWords(g, today) === words);
  return same.length > 1
    ? `${words}, ${listed(same.map(startWords))}`
    : `${words}, ${times(first)}`;
}

const WALL = new Map<string, Intl.DateTimeFormat>();

/** Minutes a zone's clock stands ahead of UTC at an instant: -360 in Denver in summer. */
export function offsetAt(at: Date, zone: string): number {
  let f = WALL.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
    });
    WALL.set(zone, f);
  }
  const parts = f.formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const wall = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((wall - Math.floor(at.getTime() / 60000) * 60000) / 60000);
}

/**
 * The instant a zone's clock reads a date and a time ("2026-10-30", "13:00:00"). A time a change
 * of clocks skips reads as the one an hour on.
 */
export function instantAt(date: string, time: string, zone: string): Date {
  const [y = 0, mo = 1, d = 1] = date.split("-").map(Number);
  const [h = 0, m = 0] = time.split(":").map(Number);
  const wall = Date.UTC(y, mo - 1, d, h, m);
  const at = (offset: number) => wall - offset * 60000;
  const guess = offsetAt(new Date(wall), zone);
  const then = offsetAt(new Date(at(guess)), zone);
  if (then === guess) return new Date(at(guess));
  if (offsetAt(new Date(at(then)), zone) === then) return new Date(at(then));
  // Neither offset reads that time: the clocks skipped it.
  return new Date(Math.max(at(guess), at(then)));
}

/** An instant as a zone's clock writes it, with its offset: "2026-10-30T13:00:00-07:00". */
export function isoAt(at: Date, zone: string): string {
  const offset = offsetAt(at, zone);
  const wall = new Date(at.getTime() + offset * 60000).toISOString().slice(0, 19);
  const two = (n: number) => String(n).padStart(2, "0");
  const abs = Math.abs(offset);
  return `${wall}${offset < 0 ? "-" : "+"}${two(Math.floor(abs / 60))}:${two(abs % 60)}`;
}

/** Whether a gathering falls on a date ("2026-11-20"), by its repeat. */
export function fallsOn(s: Schedule, date: string): boolean {
  if (s.repeat === "once") return s.on_date === date;
  if (s.from_date && date < s.from_date) return false;
  if (s.repeat === "daily") return true;
  const at = noon(date);
  if (at.getUTCDay() !== s.weekday) return false;
  if (s.repeat === "fortnightly") return !s.from_date || daysBetween(s.from_date, date) % 14 === 0;
  if (s.repeat === "monthly") {
    const day = at.getUTCDate();
    if (s.nth === -1) {
      const last = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0)).getUTCDate();
      return day + 7 > last;
    }
    return Math.ceil(day / 7) === s.nth;
  }
  return true;
}

/** Days ahead a search for the next gathering looks: past any month and any fortnight. */
const HORIZON = 400;

/** Where the sun is read for a start counted from it: the community's place. */
export interface SunPlace {
  latitude: number;
  longitude: number;
}

/**
 * The instant a start by the sun falls on a date at a place, as the prayer times there are worked
 * out (`prayerSchedule`); null where it is no such start, or the sun gives none that day.
 */
export function sunStart(
  g: Pick<Gathering, "sun" | "sun_offset">,
  date: string,
  zone: string,
  place: SunPlace,
): Date | null {
  if (!isSun(g.sun)) return null;
  try {
    const at = prayerSchedule({ ...place, timeZone: zone, date }).days[0]?.times[g.sun];
    return at ? new Date(Date.parse(at) + (g.sun_offset ?? 0) * 60000) : null;
  } catch {
    return null;
  }
}

/**
 * The next time a gathering meets on its community's clock: today's while it is still under way
 * (until its end, or its start without one), else the next to start, by its repeat. Its date
 * there, and its start and end as instants; null for a single date that has passed, or a repeat
 * that falls on no day ahead. A start by the sun is worked out for each day at `place`, and
 * without one stands at the time kept when it was saved.
 */
export function nextGathering(
  g: Schedule & Timed,
  zone: string,
  now: Date,
  place?: SunPlace | null,
): { date: string; starts: Date; ends: Date | null } | null {
  const on = (date: string) => ({
    date,
    starts: (place ? sunStart(g, date, zone, place) : null) ?? instantAt(date, g.starts_at, zone),
    ends: g.ends_at && !g.sun ? instantAt(date, g.ends_at, zone) : null,
  });
  const ahead = (n: ReturnType<typeof on>) => (n.ends ?? n.starts).getTime() > now.getTime();
  if (g.repeat === "once") {
    if (!g.on_date) return null;
    const once = on(g.on_date);
    return ahead(once) ? once : null;
  }
  const today = dateAt(now, zone);
  // A repeat that begins later is counted from its first day.
  const from = g.from_date && g.from_date > today ? g.from_date : today;
  for (let i = 0; i < HORIZON; i++) {
    const date = addCalendarDays(from, i);
    if (!fallsOn(g, date)) continue;
    const next = on(date);
    if (ahead(next)) return next;
  }
  return null;
}

/** When a gathering next meets, as `nextGathering` gives it. */
export type NextGathering = NonNullable<ReturnType<typeof nextGathering>>;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/**
 * How long until a gathering meets, as the chip over its name says it: "In 3 days" for one on a
 * single date, "Next in 3 days" for one that repeats, Now while it is under way. The span is the
 * nearest whole minute within the hour, hour within the day, then day, week past a fortnight and
 * month past two, so the chip says how near it is rather than the day the schedule already says.
 * Days are counted by the calendar on `zone`'s clock, the community's (UTC where it keeps none),
 * as the agenda names its days: by the hours, early on a Thursday a Saturday evening and a Sunday
 * afternoon both rounded to three days.
 */
export function untilWords(
  next: Pick<NextGathering, "starts">,
  now: Date,
  repeats: boolean,
  zone: string | null,
) {
  const ms = next.starts.getTime() - now.getTime();
  if (ms <= 0) return "Now";
  const minutes = Math.max(1, Math.round(ms / MINUTE));
  const hours = Math.round(ms / HOUR);
  const clock = zone || "UTC";
  const days = Math.max(1, daysBetween(dateAt(now, clock), dateAt(next.starts, clock)));
  const span =
    minutes < 60
      ? count(minutes, "minute")
      : hours < 24
        ? count(hours, "hour")
        : days < 14
          ? count(days, "day")
          : days < 60
            ? count(Math.round(days / 7), "week")
            : count(Math.round(days / 30), "month");
  return `${repeats ? "Next in" : "In"} ${span}`;
}

/** Soonest to meet first, then those with none ahead, in the order they came (a stable sort). */
export const soonestFirst = (
  a: { next: NextGathering | null },
  b: { next: NextGathering | null },
) =>
  a.next && b.next
    ? a.next.starts.getTime() - b.next.starts.getTime()
    : a.next
      ? -1
      : b.next
        ? 1
        : 0;

/**
 * A community's gatherings as its page sets them (`gatheringGroups`), the soonest to meet first,
 * whatever order they were entered in; each with when it next meets on the community's clock,
 * the soonest of its sittings. One on a single date is gone once it is over, where the read
 * keeps it to the end of its day; the rest with none ahead, or with no clock to count by, follow
 * in the order they came. `place` is where a start by the sun is read.
 */
export function bySoonest<T extends Gathering>(
  gatherings: readonly T[],
  zone: string | null,
  now: Date,
  place?: SunPlace | null,
): { group: T[]; next: NextGathering | null }[] {
  return gatheringGroups(gatherings)
    .map((group) => {
      const next = zone
        ? (group
            .flatMap((g) => {
              const n = nextGathering(g, zone, now, place);
              return n ? [n] : [];
            })
            .sort((a, b) => a.starts.getTime() - b.starts.getTime())[0] ?? null)
        : null;
      return { group, next };
    })
    .filter(({ group, next }) => next || !zone || group[0]?.repeat !== "once")
    .sort(soonestFirst);
}

/**
 * A zone as a reader anywhere knows it, "India Standard Time", "Pacific Time", for a gathering
 * online, whose readers are on other clocks; the zone's own id where none is named.
 */
export function zoneWords(zone: string, at: Date = new Date()): string {
  try {
    return (
      new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longGeneric" })
        .formatToParts(at)
        .find((p) => p.type === "timeZoneName")?.value ?? zone
    );
  } catch {
    return zone;
  }
}

/**
 * The community's place as the sun is read at it, where it has one: its coordinates, for
 * `nextGathering` and `bySoonest`.
 */
export const sunPlaceOf = (c: {
  latitude: number | null;
  longitude: number | null;
}): SunPlace | null =>
  c.latitude === null || c.longitude === null
    ? null
    : { latitude: c.latitude, longitude: c.longitude };

const REGION = new Intl.DisplayNames(["en"], { type: "region" });

/** A country's name from the code Google gives; the code itself where it names none. */
export function countryName(code: string): string {
  if (!/^[A-Z]{2}$/i.test(code)) return code;
  try {
    return REGION.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}
