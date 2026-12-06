import assert from "node:assert/strict";
import { test } from "node:test";
import { fastingMonthOf } from "@ws/practices";
import {
  clockAt,
  clockGap,
  dayIn,
  fastingNow,
  fastLength,
  kilometersBetween,
  locatedPhrase,
  placeClock,
  placeName,
  practicesGlance,
  prayerDay,
  standing,
  timeSince,
  timeUntil,
  waitBetween,
  zoneOffset,
} from "./index.ts";

const mecca = { latitude: 21.4225, longitude: 39.8262, timeZone: "Asia/Riyadh" };
const tucson = { latitude: 32.2226, longitude: -110.9747, timeZone: "America/Phoenix" };

test("before dawn last night's prayer is the one whose time it is, and dawn is next", () => {
  const day = prayerDay(mecca, new Date("2026-03-15T01:00:00Z"));
  assert.equal(day.date, "2026-03-15");
  assert.equal(day.current?.event, "night");
  assert.equal(day.next?.event, "dawn");
  assert.equal(day.next?.tomorrow, false);
  assert.deepEqual(
    day.rows.map((r) => r.event),
    ["dawn", "noon", "afternoon", "sunset", "night"],
  );
});

test("the prayer whose time it is is marked on today, and an evening's next is tomorrow's dawn", () => {
  const afternoon = prayerDay(mecca, new Date("2026-03-15T13:00:00Z"));
  assert.equal(afternoon.current?.event, "afternoon");
  assert.equal(afternoon.next?.event, "sunset");
  const evening = prayerDay(mecca, new Date("2026-03-15T18:00:00Z"));
  assert.equal(evening.current?.event, "night");
  assert.equal(evening.next?.event, "dawn");
  assert.equal(evening.next?.tomorrow, true);
  const other = prayerDay(mecca, new Date("2026-03-15T13:00:00Z"), "2026-03-20");
  assert.equal(other.today, false);
  assert.equal(other.current, null);
});

test("times read on the city's clock and counts never fall below a minute", () => {
  assert.equal(clockAt("2026-03-15T02:16:00.000Z", "Asia/Riyadh"), "5:16 AM");
  assert.equal(clockAt(null, "Asia/Riyadh"), "Unavailable");
  const now = new Date("2026-03-15T00:00:00Z");
  assert.equal(timeUntil("2026-03-15T06:14:00Z", now), "6h 14m");
  assert.equal(timeUntil("2026-03-15T00:00:20Z", now), "1m");
  assert.equal(timeSince("2026-03-14T20:00:00Z", now), "4h");
  assert.equal(timeUntil("2026-03-15T01:00:10Z", now), "1h");
  assert.equal(timeUntil("2026-03-15T05:18:00Z", now), "5h 18m");
  assert.equal(timeUntil("2026-03-15T00:18:00Z", now), "18m");
  const morning = prayerDay(mecca, new Date("2026-03-15T05:00:00Z"));
  assert.equal(morning.current?.event, "sunrise");
  assert.equal(morning.next?.event, "noon");
});

test("the month of fasting says the days to go, the fast's day and phase, and its close", () => {
  const month = fastingMonthOf(tucson, 0);
  assert.ok(month);
  const zone = tucson.timeZone;
  assert.deepEqual(fastingNow(month, zone, new Date("2026-02-10T19:00:00Z")), {
    kind: "before",
    days: 8,
  });
  const first = month.days[0];
  assert.ok(first?.dawn && first.sunset);
  const beforeDawn = fastingNow(month, zone, new Date(Date.parse(first.dawn) - 60000));
  assert.equal(beforeDawn.kind === "fasting" && beforeDawn.phase, "before-dawn");
  const midday = fastingNow(month, zone, new Date(Date.parse(first.dawn) + 3600000));
  assert.ok(midday.kind === "fasting" && midday.day === 1 && midday.of === 29);
  assert.equal(midday.phase, "fast");
  const evening = fastingNow(month, zone, new Date(Date.parse(first.sunset) + 60000));
  assert.ok(evening.kind === "broken" && evening.tomorrow?.date === "2026-02-19");
  const last = month.days.at(-1);
  assert.ok(last?.sunset);
  const done = fastingNow(month, zone, new Date(Date.parse(last.sunset) + 60000));
  assert.ok(done.kind === "broken" && done.day === 29 && done.tomorrow === null);
  assert.match(fastLength(first) ?? "", /^\d+h( \d+m)?$/);
});

test("the verse of the day follows the reader's zone, and UTC without a usable one", () => {
  const evening = new Date("2026-10-17T03:00:00Z");
  assert.equal(dayIn("America/Los_Angeles", evening), "2026-10-16");
  assert.equal(dayIn("Asia/Riyadh", evening), "2026-10-17");
  assert.equal(dayIn(null, evening), "2026-10-17");
  assert.equal(dayIn("Not/AZone", evening), "2026-10-17");
});

test("the day's standing says it as the app's head does", () => {
  const at = (iso: string) => {
    const now = new Date(iso);
    return standing(prayerDay(tucson, now), now);
  };
  assert.equal(at("2026-03-15T20:00:00Z")?.lead, "It's noon.");
  assert.match(at("2026-03-15T20:00:00Z")?.rest ?? "", /^Afternoon in \d+h \d+m\.$/);
  assert.equal(at("2026-03-15T16:00:00Z")?.lead, "The sun is up.");
  assert.match(at("2026-03-15T16:00:00Z")?.rest ?? "", /^Noon in \d+h \d+m\.$/);
  const glance = practicesGlance({ label: "Tucson", ...tucson }, new Date("2026-03-15T20:00:00Z"));
  assert.match(glance.prayer ?? "", /^It's noon\. Afternoon in \d+h \d+m\.$/);
});

test("at dawn the day stands to sunrise, which ends the dawn prayer's time", () => {
  // Tucson, March 15: dawn about 5:40 AM, sunrise about 6:56 AM (UTC-7).
  const now = new Date("2026-03-15T13:15:00Z");
  const day = prayerDay(tucson, now);
  assert.equal(day.current?.event, "dawn");
  assert.equal(day.upcoming?.event, "sunrise");
  assert.equal(day.next?.event, "noon");
  assert.equal(standing(day, now)?.lead, "It's dawn.");
  assert.match(standing(day, now)?.rest ?? "", /^Sunrise in \d+m\.$/);
});

test("a wait past a month reads in months and days", () => {
  assert.equal(waitBetween("2026-10-30", "2026-11-11"), "12 days");
  assert.equal(waitBetween("2026-10-30", "2026-10-31"), "1 day");
  assert.equal(waitBetween("2026-10-30", "2026-11-30"), "31 days");
  assert.equal(waitBetween("2026-10-30", "2027-02-07"), "3 months, 8 days");
  assert.equal(waitBetween("2026-01-31", "2026-03-31"), "2 months");
  assert.equal(waitBetween("2026-01-31", "2026-03-05"), "1 month, 5 days");
});

test("a move is measured along the earth, and when the location was taken is said loosely", () => {
  const phoenix = { latitude: 33.4484, longitude: -112.074 };
  assert.ok(Math.abs(kilometersBetween(tucson, phoenix) - 171) < 2);
  assert.equal(kilometersBetween(tucson, tucson), 0);
  const now = new Date(2026, 10, 12, 15, 0);
  assert.equal(locatedPhrase(new Date(2026, 10, 12, 14, 30), now), "updated recently");
  assert.equal(locatedPhrase(new Date(2026, 10, 12, 6, 0), now), "updated today");
  assert.equal(locatedPhrase(new Date(2026, 10, 11, 23, 0), now), "updated yesterday");
  assert.equal(locatedPhrase(new Date(2026, 10, 1, 12, 0), now), "updated a while ago");
});

test("a place's name splits into the city and where it lies", () => {
  assert.deepEqual(placeName("Denver, CO, USA"), { city: "Denver", region: "CO, USA" });
  assert.deepEqual(placeName("Cairo, Egypt"), { city: "Cairo", region: "Egypt" });
  assert.deepEqual(placeName("Your location"), { city: "Your location", region: null });
  assert.deepEqual(placeName("Singapore,"), { city: "Singapore", region: null });
});

test("a place's clock is told against the reader's, in hours and the times' short form", () => {
  const winter = new Date("2026-11-12T18:11:00Z");
  assert.equal(zoneOffset("America/Denver", winter), -420);
  assert.equal(zoneOffset("Asia/Kolkata", winter), 330);
  assert.equal(zoneOffset("UTC", winter), 0);
  assert.equal(clockGap("America/Denver", "America/Denver", winter), "Same time as you");
  assert.equal(clockGap("America/Phoenix", "America/Denver", winter), "Same time as you");
  assert.equal(clockGap("America/Denver", "America/Los_Angeles", winter), "1 hour ahead of you");
  assert.equal(clockGap("America/Los_Angeles", "America/New_York", winter), "3 hours behind you");
  assert.equal(clockGap("Asia/Kolkata", "UTC", winter), "5h 30m ahead of you");
  assert.equal(clockGap("Asia/Kolkata", "Asia/Kathmandu", winter), "15m behind you");
  assert.equal(clockGap("America/St_Johns", "America/Halifax", winter), "30m ahead of you");
  // In summer Phoenix keeps its clock while Denver moves an hour on.
  const summer = new Date("2026-07-01T18:00:00Z");
  assert.equal(clockGap("America/Phoenix", "America/Denver", summer), "1 hour behind you");
  assert.equal(placeClock("America/Denver", winter), "11:11 AM, Mountain Time");
});
