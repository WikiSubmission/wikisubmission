import assert from "node:assert/strict";
import { test } from "node:test";
import { holdsEvery, placeText, wordsOf } from "./match.ts";

const london = { name: "London", locality: "London", region: "England", country: "GB" };
const montreal = { name: "Masjid Montréal", locality: "Montréal", region: "Quebec", country: "CA" };
const finds = (query: string, place: Parameters<typeof placeText>[0]) =>
  holdsEvery(placeText(place), wordsOf(query));

test("a place is found by its city, region, country, code or name, in any order", () => {
  assert.equal(finds("uk london", london), true);
  assert.equal(finds("london united kingdom", london), true);
  assert.equal(finds("england gb", london), true);
  assert.equal(finds("masjid montreal", montreal), true);
  assert.equal(finds("canada quebec", montreal), true);
});

test("a country is found by the short name most people use for it", () => {
  assert.equal(finds("uae", { name: "Dubai", country: "AE" }), true);
  assert.equal(finds("ksa riyadh", { name: "Riyadh", locality: "Riyadh", country: "SA" }), true);
  assert.equal(finds("turkey", { name: "Istanbul", country: "TR" }), true);
  assert.equal(finds("holland", { name: "Amsterdam", country: "NL" }), true);
});

test("every word typed must be somewhere in the place", () => {
  assert.equal(finds("london france", london), false);
  assert.equal(finds("uk", montreal), false);
});

test("a place with no city or region is found by its name and country", () => {
  assert.equal(finds("dubai emirates", { name: "Dubai", country: "AE" }), true);
});

test("no words typed hold everywhere", () => {
  assert.deepEqual(wordsOf("   "), []);
  assert.equal(holdsEvery("anything", []), true);
});
