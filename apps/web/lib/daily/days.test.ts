import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, isDay, latestDay, localDay, untilTomorrow } from "./days.ts";

test("a day is a real date of the calendar as YYYY-MM-DD", () => {
  assert.equal(isDay("2026-11-21"), true);
  assert.equal(isDay("2024-02-29"), true);
  assert.equal(isDay("2026-02-29"), false);
  assert.equal(isDay("2026-13-01"), false);
  assert.equal(isDay("2026-1-01"), false);
  assert.equal(isDay("nope"), false);
});

test("days add across months and years", () => {
  assert.equal(addDays("2026-11-30", 1), "2026-12-01");
  assert.equal(addDays("2026-01-01", -1), "2025-12-31");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
});

test("the browser's day is its own calendar's, not UTC's", () => {
  assert.equal(localDay(new Date(2026, 10, 21, 23, 59)), "2026-11-21");
});

test("the latest day anyone is on is tomorrow in UTC", () => {
  assert.equal(latestDay(new Date("2026-11-21T23:00:00Z")), "2026-11-22");
});

test("the next day begins at the browser's own midnight", () => {
  assert.equal(untilTomorrow(new Date(2026, 10, 21, 23, 0)), 3_600_000);
  assert.equal(untilTomorrow(new Date(2026, 10, 21, 0, 0)), 86_400_000);
});
