import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import {
  compassPoint,
  dateAt,
  fastingMonth,
  fastingMonthOf,
  practicePlace,
  prayerNow,
  prayerSchedule,
  qiblaFor,
  qiblaMethod,
  qiblaOff,
  qiblaTurn,
  scheduleRequest,
  timeZone,
} from "./index.ts";

const mecca = {
  latitude: 21.4225,
  longitude: 39.8262,
  timeZone: "Asia/Riyadh",
  date: "2026-03-15",
};

test("the migrated calculation holds the reference schedule", () => {
  assert.deepEqual(prayerSchedule(mecca).days[0]?.times, {
    dawn: "2026-03-15T02:16:00.000Z",
    sunrise: "2026-03-15T03:30:00.000Z",
    noon: "2026-03-15T09:31:00.000Z",
    afternoon: "2026-03-15T12:54:00.000Z",
    sunset: "2026-03-15T15:30:00.000Z",
    night: "2026-03-15T16:44:00.000Z",
  });
});

test("the midpoint sets the afternoon halfway from noon to sunset, and nothing else", () => {
  const shadow = prayerSchedule(mecca).days[0]?.times;
  const midpoint = prayerSchedule({ ...mecca, midpoint: true }).days[0]?.times;
  assert.ok(shadow?.noon && shadow.sunset && midpoint?.afternoon);
  const half = (Date.parse(shadow.noon) + Date.parse(shadow.sunset)) / 2;
  assert.ok(Math.abs(Date.parse(midpoint.afternoon) - half) <= 60_000);
  assert.notEqual(midpoint.afternoon, shadow.afternoon);
  assert.deepEqual({ ...midpoint, afternoon: null }, { ...shadow, afternoon: null });
  assert.throws(() => scheduleRequest({ ...mecca, midpoint: "yes" }));
});

test("the hours before dawn belong to last night's prayer, and sunrise holds until noon", () => {
  const schedule = prayerSchedule({ ...mecca, date: "2026-03-14", days: 3 });
  const today = schedule.days[1]?.times;
  assert.ok(today?.dawn && today.sunrise && today.night);
  const beforeDawn = prayerNow(schedule, new Date(Date.parse(today.dawn) - 60000));
  assert.equal(beforeDawn.current?.event, "night");
  assert.equal(beforeDawn.current?.at, schedule.days[0]?.times.night);
  assert.equal(beforeDawn.next?.event, "dawn");
  const atDawn = prayerNow(schedule, new Date(today.dawn));
  assert.equal(atDawn.current?.event, "dawn");
  assert.equal(atDawn.next?.event, "noon");
  const afterSunrise = prayerNow(schedule, new Date(Date.parse(today.sunrise) + 60000));
  assert.equal(afterSunrise.current?.event, "sunrise");
  assert.equal(afterSunrise.next?.event, "noon");
  const evening = prayerNow(schedule, new Date(Date.parse(today.night) + 60000));
  assert.equal(evening.current?.event, "night");
  assert.equal(evening.next?.at, schedule.days[2]?.times.dawn);
});

test("polar days leave unavailable events null instead of inventing sunrise or sunset", () => {
  const day = prayerSchedule({
    latitude: 69.6492,
    longitude: 18.9553,
    timeZone: "Europe/Oslo",
    date: "2026-06-21",
  }).days[0];
  assert.ok(day);
  assert.equal(day.times.sunrise, null);
  assert.equal(day.times.sunset, null);
  assert.equal(day.times.dawn, null);
  assert.equal(day.times.night, null);
  assert.ok(day.times.noon);
});

test("summer nights far north keep night, then dawn, then sunrise, apart", () => {
  for (const place of [
    { latitude: 51.5074, longitude: -0.1278, timeZone: "Europe/London" },
    { latitude: 59.3293, longitude: 18.0686, timeZone: "Europe/Stockholm" },
  ]) {
    const schedule = prayerSchedule({ ...place, date: "2026-06-20", days: 2 });
    const night = schedule.days[0]?.times.night;
    const { dawn, sunrise } = schedule.days[1]?.times ?? {};
    assert.ok(night && dawn && sunrise, place.timeZone);
    assert.ok(night < dawn, `${place.timeZone}: night ${night} before dawn ${dawn}`);
    assert.ok(dawn < sunrise, `${place.timeZone}: dawn ${dawn} before sunrise ${sunrise}`);
    // Between dawn and sunrise the dawn prayer's time holds; it never flips back to night.
    const between = new Date((Date.parse(dawn) + Date.parse(sunrise)) / 2);
    assert.equal(prayerNow(schedule, between).current?.event, "dawn", place.timeZone);
  }
  // London's June 21: dawn a seventh of the night before sunrise, night a seventh after sunset.
  assert.deepEqual(
    prayerSchedule({
      latitude: 51.5074,
      longitude: -0.1278,
      timeZone: "Europe/London",
      date: "2026-06-21",
    }).days[0]?.times,
    {
      dawn: "2026-06-21T02:40:00.000Z",
      sunrise: "2026-06-21T03:43:00.000Z",
      noon: "2026-06-21T12:03:00.000Z",
      afternoon: "2026-06-21T16:25:00.000Z",
      sunset: "2026-06-21T20:22:00.000Z",
      night: "2026-06-21T21:25:00.000Z",
    },
  );
});

test("every time is a whole minute", () => {
  const schedule = prayerSchedule({
    latitude: -54.8019,
    longitude: -68.303,
    timeZone: "America/Argentina/Ushuaia",
    date: "2026-12-20",
    days: 3,
  });
  for (const day of schedule.days)
    for (const at of Object.values(day.times)) if (at) assert.equal(Date.parse(at) % 60000, 0);
});

test("a time zone is kept as given, not as the runtime's older name for it", () => {
  assert.equal(timeZone("Asia/Kolkata"), "Asia/Kolkata");
  assert.equal(timeZone("Europe/Kyiv"), "Europe/Kyiv");
  assert.equal(
    practicePlace({ ...mecca, label: "Delhi", timeZone: "Asia/Kolkata" }).timeZone,
    "Asia/Kolkata",
  );
  assert.throws(() => timeZone("Factory"));
});

test("a civil day stays correct on both sides of the International Date Line", () => {
  for (const location of [
    { latitude: 1.8721, longitude: -157.4278, timeZone: "Pacific/Kiritimati" },
    { latitude: -13.8333, longitude: -171.75, timeZone: "Pacific/Apia" },
    { latitude: 35.6762, longitude: 139.6503, timeZone: "Asia/Tokyo" },
    { latitude: -36.8485, longitude: 174.7633, timeZone: "Pacific/Auckland" },
  ]) {
    const schedule = prayerSchedule({ ...location, date: "2026-01-02", days: 3 });
    for (const day of schedule.days) {
      for (const event of ["sunrise", "noon", "sunset"] as const) {
        const at = day.times[event];
        assert.ok(at);
        assert.equal(
          dateAt(new Date(at), location.timeZone),
          day.date,
          `${location.timeZone} ${event}`,
        );
      }
    }
  }
});

test("a schedule crosses daylight-saving changes as local calendar days", () => {
  const zone = "America/New_York";
  const schedule = prayerSchedule({
    latitude: 40.7128,
    longitude: -74.006,
    timeZone: zone,
    date: "2026-03-07",
    days: 3,
  });
  assert.deepEqual(
    schedule.days.map((d) => d.date),
    ["2026-03-07", "2026-03-08", "2026-03-09"],
  );
  for (const day of schedule.days) {
    assert.ok(day.times.noon);
    assert.equal(dateAt(new Date(day.times.noon), zone), day.date);
  }
  const localHour = (at: string) =>
    Number(
      new Intl.DateTimeFormat("en-US", {
        timeZone: zone,
        hour: "numeric",
        hourCycle: "h23",
      }).format(new Date(at)),
    );
  assert.equal(
    localHour(schedule.days[1]?.times.noon ?? "") - localHour(schedule.days[0]?.times.noon ?? ""),
    1,
  );
});

test("calculation does not depend on the server or browser time zone", () => {
  const source = new URL("./index.ts", import.meta.url).href;
  const code = `import { prayerSchedule } from ${JSON.stringify(source)}; console.log(JSON.stringify(prayerSchedule(${JSON.stringify({ ...mecca, days: 3 })})));`;
  const calculate = (TZ: string) =>
    execFileSync(process.execPath, ["--input-type=module", "-e", code], {
      env: { TZ },
      encoding: "utf8",
    }).trim();
  assert.equal(calculate("UTC"), calculate("America/Los_Angeles"));
  assert.equal(calculate("UTC"), calculate("Pacific/Auckland"));
});

test("the request boundary accepts zero coordinates and rejects invalid or unbounded input", () => {
  assert.equal(scheduleRequest({ ...mecca, latitude: 0, longitude: 0 }).latitude, 0);
  for (const patch of [
    { latitude: NaN },
    { longitude: Infinity },
    { latitude: 91 },
    { longitude: -181 },
    { date: "2026-02-29" },
    { date: "2026-13-01" },
    { date: "1999-12-31" },
    { date: "2100-12-31", days: 2 },
    { days: 32 },
    { days: 1.5 },
    { timeZone: "Mars/Olympus" },
  ])
    assert.throws(() => scheduleRequest({ ...mecca, ...patch }));
  assert.throws(() => practicePlace({ ...mecca, label: "Home\nHere" }));
  assert.throws(() => practicePlace({ ...mecca, label: " " }));
});

const tucson = { latitude: 32.2226, longitude: -110.9747, timeZone: "America/Phoenix" };
const newYork = { latitude: 40.7128, longitude: -74.006, timeZone: "America/New_York" };
const tokyo = { latitude: 35.6762, longitude: 139.6503, timeZone: "Asia/Tokyo" };

test("2026's month of fasting matches Masjid Tucson's dates", () => {
  // The new moons fell on 17 February at 12:01 and 19 March at 1:23 UTC. Tucson saw the first
  // before its sunset and the second (18 March, 6:23 PM there) before its sunset too.
  const month = fastingMonthOf(tucson, 0);
  assert.ok(month);
  assert.equal(month.first, "2026-02-18");
  assert.equal(month.last, "2026-03-18");
  assert.equal(month.nightOfDestiny, "2026-03-15");
  assert.equal(month.days.length, 29);
  assert.equal(month.days[0]?.date, "2026-02-18");
  assert.equal(month.days.at(-1)?.date, "2026-03-18");
  for (const day of month.days) assert.ok(day.dawn && day.sunset && day.dawn < day.sunset);
});

test("a new moon after sunset begins or ends the month a day later", () => {
  // New York saw the closing new moon at 9:23 PM, after sunset: one more fast.
  assert.equal(fastingMonthOf(newYork, 0)?.last, "2026-03-19");
  // Tokyo saw the opening new moon at 9:01 PM, after sunset: the fast began a day later.
  assert.equal(fastingMonthOf(tokyo, 0)?.first, "2026-02-19");
});

test("near the edges of 2000 to 2100 a month is null, never an error", () => {
  for (let years = -30; years <= 80; years++) {
    const month = fastingMonthOf(tucson, years);
    if (month) assert.ok(month.first >= "2000-01-01" && month.last <= "2100-12-31");
  }
  assert.equal(fastingMonthOf(tucson, -30), null);
  assert.equal(fastingMonthOf(tucson, 80), null);
});

test("the month shown is the one under way, then the next once its last fast has passed", () => {
  assert.equal(fastingMonth(tucson, new Date("2026-03-01T12:00:00Z"))?.first, "2026-02-18");
  assert.equal(fastingMonth(tucson, new Date("2026-03-18T23:00:00Z"))?.first, "2026-02-18");
  const next = fastingMonth(tucson, new Date("2026-10-11T12:00:00Z"));
  assert.ok(next);
  assert.ok(next.first > "2027-01-01" && next.first < "2027-03-01");
  assert.ok(next.days.length === 29 || next.days.length === 30);
  assert.equal(fastingMonth(tucson, new Date("2026-01-10T12:00:00Z"))?.first, "2026-02-18");
});

test("the prayer's direction: the great circle worldwide, the old app's reckoning in North America", () => {
  const near = (value: number, expected: number) => assert.ok(Math.abs(value - expected) < 0.2);
  near(qiblaFor({ latitude: 51.5074, longitude: -0.1278 }), 119.0);
  near(qiblaFor({ latitude: -33.8688, longitude: 151.2093 }), 277.5);
  near(qiblaFor({ latitude: 32.2226, longitude: -110.9747 }), 94.1);
});

test("the person's method stands over the region's, as the app's does", () => {
  const denver = { latitude: 39.7392, longitude: -104.9903 };
  const london = { latitude: 51.5074, longitude: -0.1278 };
  assert.equal(qiblaMethod(denver), "north_america");
  assert.equal(qiblaMethod(london), "worldwide");
  assert.equal(qiblaMethod(denver, "worldwide"), "worldwide");
  assert.equal(qiblaMethod(london, "north_america"), "north_america");
  assert.equal(qiblaMethod(london, "elsewhere"), "worldwide");
  assert.notEqual(Math.floor(qiblaFor(denver)), Math.floor(qiblaFor(denver, "worldwide")));
});

test("a heading against the qibla: the point, how far off and which way to turn", () => {
  assert.equal(compassPoint(98), "E");
  assert.equal(compassPoint(350), "N");
  assert.equal(compassPoint(119), "SE");
  assert.equal(qiblaOff(350, 10), 20);
  assert.equal(qiblaOff(10, 350), 20);
  assert.equal(qiblaTurn(30, 10), "left");
  assert.equal(qiblaTurn(350, 10), "right");
  assert.equal(qiblaTurn(10, 10), null);
});
