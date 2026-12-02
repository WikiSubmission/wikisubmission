import {
  CALCULATION_VERSION,
  PRAYER_EVENTS,
  type Prayer,
  type PrayerDay,
  type PrayerEvent,
  type PrayerSchedule,
} from "@ws/db/contract";
import { CalculationMethod, Coordinates, HighLatitudeRule, PrayerTimes } from "adhan";
import { addCalendarDays, dateAt, scheduleRequest } from "./validation.ts";

/** Adhan rounds to the minute but can leave half a second over; the minute is what is meant. */
const instant = (date: Date): string | null =>
  Number.isFinite(date.getTime())
    ? new Date(Math.round(date.getTime() / 60000) * 60000).toISOString()
    : null;

/**
 * Karachi's 18 degrees, with a bound for summer nights far from the equator. Past 48 degrees north
 * or south the sun may never sink 18 degrees, and Adhan's default puts dawn and night together at
 * the middle of the night. There, dawn comes no earlier than a seventh of the night before sunrise
 * and night no later than a seventh after sunset, as Adhan recommends. Nearer the equator the
 * default stands.
 */
function method(latitude: number) {
  const parameters = CalculationMethod.Karachi();
  parameters.highLatitudeRule =
    Math.abs(latitude) > 48
      ? HighLatitudeRule.SeventhOfTheNight
      : HighLatitudeRule.MiddleOfTheNight;
  return parameters;
}

/**
 * The afternoon prayer at the midpoint between noon and sunset (`MIDPOINT_PREFERENCE`), as the old
 * service worked it out (its `asr_adjustment`): halfway through the light that is left after noon.
 */
const midpoint = (noon: Date, sunset: Date): Date =>
  new Date((noon.getTime() + sunset.getTime()) / 2);

/** Pure calculation shared by the browser, the HTTP API and any future reminder worker. */
export function prayerSchedule(input: unknown): PrayerSchedule {
  const request = scheduleRequest(input);
  const days: PrayerDay[] = [];
  for (let i = 0; i < request.days; i++) {
    const date = addCalendarDays(request.date, i);
    const calculate = (calendar: string) => {
      const [year, month, day] = calendar.split("-").map(Number) as [number, number, number];
      // Adhan reads local calendar fields and returns absolute UTC instants.
      return new PrayerTimes(
        new Coordinates(request.latitude, request.longitude),
        new Date(year, month - 1, day, 12),
        method(request.latitude),
      );
    };
    let times = calculate(date);
    if (Number.isFinite(times.dhuhr.getTime())) {
      // Civil zones can cross the geographical date line, as in Kiritimati and Samoa.
      // Align solar noon with the requested civil day before calculating the other events.
      const noonDate = dateAt(times.dhuhr, request.timeZone);
      const shift = Math.round(
        (Date.parse(`${date}T12:00:00Z`) - Date.parse(`${noonDate}T12:00:00Z`)) / 86400000,
      );
      if (shift) times = calculate(addCalendarDays(date, shift));
    }
    days.push({
      date,
      times: {
        dawn: instant(times.fajr),
        sunrise: instant(times.sunrise),
        noon: instant(times.dhuhr),
        afternoon: instant(request.midpoint ? midpoint(times.dhuhr, times.sunset) : times.asr),
        sunset: instant(times.maghrib),
        night: instant(times.isha),
      },
    });
  }
  return { calculationVersion: CALCULATION_VERSION, timeZone: request.timeZone, days };
}

export interface PrayerMoment<E extends PrayerEvent = PrayerEvent> {
  event: E;
  at: string;
}

/**
 * Where the day stands, from a schedule that runs from yesterday to tomorrow: the event whose time
 * it is (a prayer, or sunrise, which ends the dawn prayer's time and holds until noon) and the
 * next prayer. The hours before dawn belong to last night's prayer, and an evening's next prayer
 * is tomorrow's dawn. Sunrise is never the next prayer.
 */
export function prayerNow(
  schedule: PrayerSchedule,
  now: Date,
): { current: PrayerMoment | null; next: PrayerMoment<Prayer> | null } {
  const at = now.getTime();
  const events = schedule.days
    .flatMap((day) =>
      PRAYER_EVENTS.flatMap((event) => {
        const time = day.times[event];
        return time ? [{ event, at: time }] : [];
      }),
    )
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const current = events.filter((e) => Date.parse(e.at) <= at).at(-1) ?? null;
  const next = events.find((e) => e.event !== "sunrise" && Date.parse(e.at) > at);
  return { current, next: next ? { event: next.event as Prayer, at: next.at } : null };
}
