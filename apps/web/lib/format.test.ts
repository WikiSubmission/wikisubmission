import assert from "node:assert/strict";
import { test } from "node:test";
import { agoShort, timeOfDay } from "./format.ts";

test("a moment in history reads as how long ago, then the day", () => {
  const now = new Date(2026, 10, 11, 15, 0).getTime();
  const at = (minutesBefore: number) => new Date(now - minutesBefore * 60_000).toISOString();
  assert.equal(agoShort(at(0.5), now), "Just now");
  assert.equal(agoShort(at(2), now), "2m ago");
  assert.equal(agoShort(at(90), now), "1h ago");
  assert.equal(agoShort(new Date(2026, 10, 10, 23, 0).toISOString(), now), "Yesterday");
  assert.equal(agoShort(new Date(2026, 10, 8, 9, 0).toISOString(), now), "Nov 8");
  assert.equal(agoShort(new Date(2025, 2, 1, 9, 0).toISOString(), now), "Mar 1, 2025");
});

test("a time of day leaves its minutes out on the hour", () => {
  const at = (iso: string, options?: Intl.DateTimeFormatOptions) =>
    timeOfDay(new Date(iso), { timeZone: "UTC", ...options });
  assert.equal(at("2026-11-14T12:00:00Z"), "12 PM");
  assert.equal(at("2026-11-14T13:30:00Z"), "1:30 PM");
  assert.equal(at("2026-11-14T00:05:00Z"), "12:05 AM");
  assert.equal(at("2026-11-14T18:00:00Z", { month: "short", day: "numeric" }), "Nov 14, 6 PM");
  assert.equal(at("2026-11-14T18:00:00Z", { timeZoneName: "short" }), "6 PM UTC");
  assert.equal(at("2026-11-14T13:00:00Z", { hourCycle: "h23" }), "13:00");
});
