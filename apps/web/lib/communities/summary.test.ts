import assert from "node:assert/strict";
import { test } from "node:test";
import { areaSummary, summaryWords } from "./summary.ts";

const said = (places: string[], countries: string[]) => {
  const s = areaSummary(places, countries);
  return s ? summaryWords(s) : "";
};

test("an area is one sentence naming its first places and its country", () => {
  assert.equal(
    said(
      ["Los Angeles", "Irvine", "Tucson", "Phoenix", "Irvine", "Dallas", "Austin", "Miami"],
      ["United States", "United States"],
    ),
    "Los Angeles, Irvine, Tucson, Phoenix, Dallas and 2 more in the United States.",
  );
  assert.equal(
    said(["Greater Toronto", "Lower Mainland"], ["Canada"]),
    "Greater Toronto and Lower Mainland in Canada.",
  );
  assert.equal(said(["Sydney"], ["Australia"]), "Sydney in Australia.");
});

test("an area of many countries names three, then says there are more", () => {
  assert.equal(
    said(
      ["Stockholm", "Berlin", "Paris"],
      ["Sweden", "Germany", "France", "Netherlands", "Germany"],
    ),
    "Stockholm, Berlin and Paris in Sweden, Germany, France and beyond.",
  );
  assert.equal(
    said(["London", "Amsterdam"], ["United Kingdom", "Netherlands"]),
    "London and Amsterdam in the United Kingdom and the Netherlands.",
  );
});

test("an area with no place says nothing, and one with no country names its places alone", () => {
  assert.equal(said([], ["Canada"]), "");
  assert.equal(said(["Somewhere"], [""]), "Somewhere.");
});

test("the rest are counted apart, so a page can link them", () => {
  assert.deepEqual(areaSummary(["A", "B", "C", "D", "E", "F", "G"], []), {
    before: "A, B, C, D, E and ",
    more: 2,
    after: ".",
  });
  assert.deepEqual(areaSummary(["A", "B"], ["Canada", "Sweden"]), {
    before: "A and B",
    more: 0,
    after: " in Canada and Sweden.",
  });
});
