import assert from "node:assert/strict";
import { test } from "node:test";
import { areaSummary } from "./summary.ts";

test("an area is one sentence naming its first places and its country", () => {
  assert.equal(
    areaSummary(
      ["Greater Los Angeles", "San Francisco Bay Area", "Tucson", "Phoenix"],
      ["United States", "United States"],
    ),
    "Greater Los Angeles, San Francisco Bay Area, Tucson and more in the United States.",
  );
  assert.equal(
    areaSummary(["Greater Toronto", "Lower Mainland"], ["Canada"]),
    "Greater Toronto and Lower Mainland in Canada.",
  );
  assert.equal(areaSummary(["Sydney"], ["Australia"]), "Sydney in Australia.");
});

test("an area of many countries names three, then says there are more", () => {
  assert.equal(
    areaSummary(
      ["Stockholm", "Berlin", "Paris"],
      ["Sweden", "Germany", "France", "Netherlands", "Germany"],
    ),
    "Stockholm, Berlin and Paris in Sweden, Germany, France and beyond.",
  );
  assert.equal(
    areaSummary(["London", "Amsterdam"], ["United Kingdom", "Netherlands"]),
    "London and Amsterdam in the United Kingdom and the Netherlands.",
  );
});

test("an area with no place says nothing, and one with no country names its places alone", () => {
  assert.equal(areaSummary([], ["Canada"]), "");
  assert.equal(areaSummary(["Somewhere"], [""]), "Somewhere.");
});
