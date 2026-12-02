import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fastingMonthOf } from "./index.ts";

/**
 * The first and last fasts the iOS app is also held to (`FastingMonthTests.swift`), which works
 * the new moon out by Meeus where the site asks `astronomy-engine`: a change to either rule fails
 * here or there before the two clients name different days.
 */
const fixture = JSON.parse(
  readFileSync(new URL("./first-fasts.json", import.meta.url), "utf8"),
) as {
  cities: Array<{ label: string; latitude: number; longitude: number; timeZone: string }>;
  cases: Array<{ city: string; years: number; first: string; last: string; nearSunset?: number[] }>;
};

test("the month of fasting opens and closes on the fixture's days", () => {
  assert.ok(fixture.cases.length > 0);
  for (const c of fixture.cases) {
    const city = fixture.cities.find((x) => x.label === c.city);
    assert.ok(city, c.city);
    const month = fastingMonthOf(city, c.years);
    assert.equal(month?.first, c.first, `${c.city}, ${c.years}: first fast`);
    assert.equal(month?.last, c.last, `${c.city}, ${c.years}: last fast`);
  }
});

test("the fixture holds a new moon within a minute of sunset", () => {
  assert.ok(fixture.cases.some((c) => c.nearSunset?.some((m) => Math.abs(m) < 1)));
});
