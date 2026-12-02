// Writes the first and last fasts that both clients test against (`src/first-fasts.json`), from
// this package's own month of fasting: the site's answer is the reference, and the iOS app's
// (`FastingMonth.swift`, by Meeus) is held to it. Run it again only when the rule changes:
// `node scripts/first-fasts.ts > src/first-fasts.json`, then `pnpm exec biome format --write`.
import { dateAt, fastingMonthOf, prayerSchedule } from "../src/index.ts";

const cities = [
  { label: "Tucson, AZ", latitude: 32.2226, longitude: -110.9747, timeZone: "America/Phoenix" },
  { label: "New York, NY", latitude: 40.7128, longitude: -74.006, timeZone: "America/New_York" },
  { label: "London, England", latitude: 51.5074, longitude: -0.1278, timeZone: "Europe/London" },
  { label: "Jakarta, Indonesia", latitude: -6.2088, longitude: 106.8456, timeZone: "Asia/Jakarta" },
  { label: "Tokyo, Japan", latitude: 35.6762, longitude: 139.6503, timeZone: "Asia/Tokyo" },
  {
    label: "Auckland, New Zealand",
    latitude: -36.8485,
    longitude: 174.7633,
    timeZone: "Pacific/Auckland",
  },
];

/** A new moon this close to the day's sunset, either side, marks a case as near. */
const NEAR_MINUTES = 15;

/** Minutes from the day's sunset to a new moon at a place: negative is before it. */
function fromSunset(city: (typeof cities)[number], moon: string): number {
  const date = dateAt(new Date(moon), city.timeZone);
  const sunset = prayerSchedule({ ...city, date }).days[0]?.times.sunset;
  return sunset ? (Date.parse(moon) - Date.parse(sunset)) / 60000 : Number.POSITIVE_INFINITY;
}

const cases = [];
for (let years = -10; years <= 10; years++)
  for (const city of cities) {
    const month = fastingMonthOf(city, years);
    if (!month) throw new Error(`${city.label}, ${years}: no month`);
    const gaps = month.newMoons.map((moon) => fromSunset(city, moon));
    cases.push({
      city: city.label,
      years,
      first: month.first,
      last: month.last,
      ...(gaps.some((m) => Math.abs(m) < NEAR_MINUTES)
        ? { nearSunset: gaps.map((m) => Math.round(m * 10) / 10) }
        : {}),
    });
  }

process.stdout.write(
  `${JSON.stringify(
    {
      about:
        "The first and last fasts by the site's rule (packages/practices/src/fasting.ts), for both clients' tests. years counts lunar years from 2026's month. nearSunset, where a new moon falls within 15 minutes of that day's sunset, gives each new moon's minutes from it, the opening's then the closing's.",
      cities,
      cases,
    },
    null,
    2,
  )}\n`,
);
