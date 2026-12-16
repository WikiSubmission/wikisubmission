import assert from "node:assert/strict";
import { test } from "node:test";
import { areaFigures, areaSummary } from "./summary.ts";

test("an area is said in one line, a country count only where it holds more than one", () => {
  assert.equal(
    areaSummary({ places: 11, countries: 1, people: 16, gatherings: 12 }),
    "11 places, 16 people to reach and 12 gatherings",
  );
  assert.equal(
    areaSummary({ places: 9, countries: 6, people: 14, gatherings: 8 }),
    "9 places in 6 countries, 14 people to reach and 8 gatherings",
  );
});

test("one of a thing is singular, and a part that counts nothing is left out", () => {
  assert.equal(
    areaSummary({ places: 1, countries: 1, people: 1, gatherings: 1 }),
    "1 place, 1 person to reach and 1 gathering",
  );
  assert.equal(
    areaSummary({ places: 2, countries: 1, people: 0, gatherings: 3 }),
    "2 places and 3 gatherings",
  );
  assert.equal(
    areaSummary({ places: 2, countries: 2, people: 0, gatherings: 0 }),
    "2 places in 2 countries",
  );
  assert.equal(areaSummary({ places: 0, countries: 0, people: 0, gatherings: 0 }), "");
});

test("an area's figures add what its communities list", () => {
  const rows = [
    { country: "US", contactCount: 2, meetups: [1, 2] },
    { country: "US", contactCount: 1, meetups: [] },
    { country: "CA", contactCount: 0, meetups: [1] },
  ];
  assert.deepEqual(areaFigures(rows, 2), { places: 2, countries: 2, people: 3, gatherings: 3 });
});
