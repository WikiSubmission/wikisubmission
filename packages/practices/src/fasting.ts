import type { FastingMonth, PracticePlace } from "@ws/db/contract";
import { SearchMoonPhase } from "astronomy-engine";
import { prayerSchedule } from "./prayers.ts";
import { addCalendarDays, dateAt, daysBetween } from "./validation.ts";

/** The new moon that opened the month of fasting in 2026 (17 February, 12:01 UTC). */
const ANCHOR = Date.parse("2026-02-17T12:01:00Z");
/** The mean lunation; twelve of them make the lunar year. */
const LUNATION = 29.530588853 * 86400000;
const DAY = 86400000;
/** The calendar the schedule reads (calendarDate). */
const FIRST_DAY = "2000-01-01";
const LAST_DAY = "2100-12-31";

/** The new moon nearest an estimate, which is within a day of it; null past the library's reach. */
function newMoonNear(estimate: number): Date | null {
  return SearchMoonPhase(0, new Date(estimate - 3 * DAY), 6)?.date ?? null;
}

/**
 * Where a new moon falls against the place's sunset. A lunar day begins at sunset, so a new moon
 * born before that day's sunset begins the new month from that sunset, and one born after it
 * begins the month from the next day's. Where the sun does not set that day, the new moon counts
 * as before it.
 */
function bornBeforeSunset(place: Omit<PracticePlace, "label">, moon: Date) {
  const date = dateAt(moon, place.timeZone);
  // Outside the calendar the schedule reads, so the caller answers null rather than throwing.
  if (date < FIRST_DAY || date > LAST_DAY) return null;
  const sunset = prayerSchedule({ ...place, date }).days[0]?.times.sunset;
  return { date, before: !sunset || moon.getTime() < Date.parse(sunset) };
}

/**
 * The month of fasting that opens with the new moon `months` lunar years after 2026's, at a place:
 * the first fast is the day after a new moon born before sunset (two days after one born after
 * it), and the last fast is the day of the next new moon if it is born before sunset (the day
 * after if not), as Masjid Tucson counts it. Null outside 2000 to 2100.
 */
export function fastingMonthOf(
  place: Omit<PracticePlace, "label">,
  years: number,
): FastingMonth | null {
  const opening = newMoonNear(ANCHOR + years * 12 * LUNATION);
  const closing = opening ? newMoonNear(opening.getTime() + LUNATION) : null;
  if (!opening || !closing) return null;
  const start = bornBeforeSunset(place, opening);
  const end = bornBeforeSunset(place, closing);
  if (!start || !end) return null;
  const first = addCalendarDays(start.date, start.before ? 1 : 2);
  const last = end.before ? end.date : addCalendarDays(end.date, 1);
  if (first < FIRST_DAY || last > LAST_DAY) return null;
  const schedule = prayerSchedule({ ...place, date: first, days: daysBetween(first, last) + 1 });
  return {
    first,
    last,
    nightOfDestiny: addCalendarDays(first, 25),
    newMoons: [opening.toISOString(), closing.toISOString()],
    days: schedule.days.map((day) => ({
      date: day.date,
      dawn: day.times.dawn,
      sunset: day.times.sunset,
    })),
  };
}

/** The month of fasting under way at a place, or the next one once the last has passed. */
export function fastingMonth(place: Omit<PracticePlace, "label">, now: Date): FastingMonth | null {
  const today = dateAt(now, place.timeZone);
  const around = Math.floor((now.getTime() - ANCHOR) / (12 * LUNATION));
  for (let years = around - 1; years <= around + 2; years++) {
    const month = fastingMonthOf(place, years);
    if (month && month.last >= today) return month;
  }
  return null;
}
