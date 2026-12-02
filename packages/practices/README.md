# @ws/practices

The prayer times and the month of fasting, worked out for a place, shared by the website and its
API. No network calls, secrets, storage or React. The wire types live in `@ws/db/contract`.

- `prayerSchedule(input)` validates coordinates, an IANA time zone, a Gregorian date and one to
  31 days, and returns each day's events as UTC instants, null where one cannot be worked out.
- `prayerNow(schedule, now)` names the event whose time it is (a prayer, or sunrise, which ends
  the dawn prayer's time and holds until noon) and the next prayer, from a schedule that runs from
  yesterday to tomorrow. Sunrise is never the next prayer.
- `fastingMonth(place, now)` is the month of fasting under way at a place, or the next one;
  `fastingMonthOf(place, years)` is the one that opens `years` lunar years after 2026's, or null
  when it reaches outside 2000 to 2100. Each gives the first and last fasts, the Night of Destiny
  and every day's dawn and sunset.
- `practicePlace(input)` validates a city as the browser and the account keep it. A time zone is
  kept as given (`Asia/Kolkata` stays `Asia/Kolkata`, though V8 resolves it to `Asia/Calcutta`).
- `dateAt`, `addCalendarDays` and `daysBetween` read calendar days at a place, whatever the
  machine's time zone, without assuming every local day lasts 24 hours.

The prayers are Adhan's Karachi method: 18 degrees for dawn and night and the shadow-length
afternoon. Past 48 degrees north or south, where a summer sun may never sink 18 degrees, dawn
comes no earlier than a seventh of the night before sunrise and night no later than a seventh of
it after sunset (Adhan's seventh of the night); nearer the equator Adhan's middle of the night
bound stands. Every time is a whole minute. Civil dates are aligned at solar noon so Samoa and
Kiritimati work across the date line. The month of fasting follows Masjid Tucson: a new moon (found with `astronomy-engine`) born
before the place's sunset makes the next day a fast, and one born after it the day after that;
the next new moon ends the month the same way.

```bash
pnpm --filter @ws/practices test
pnpm --filter @ws/practices typecheck
```

The tests hold the inherited schedule, 2026's published fasting dates (Tucson, New York and
Tokyo), date-line places, daylight saving, the host's time zone, polar days, London's and
Stockholm's summer nights, tomorrow's dawn, the calendar's edges and invalid or unbounded input.
The first and last fasts for six cities across 21 years, including new moons within a minute of
sunset, are a fixture (`src/first-fasts.json`) that this package's tests and the iOS app's
(`FastingMonthTests.swift`, whose new moon is Meeus's) both assert; `scripts/first-fasts.ts` writes
it from this package when the rule changes.
Keep `CALCULATION_VERSION` and the tests in step when a rule changes; it is `karachi-18-v2` since
the high-latitude bound (2026-10-17).
