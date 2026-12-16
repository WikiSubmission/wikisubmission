import assert from "node:assert/strict";
import { test } from "node:test";
import { areaSummary, placed, summaryWords } from "./summary.ts";

const said = (places: string[]) => {
  const s = areaSummary(places);
  return s ? summaryWords(s) : "";
};

test("an area is one sentence naming its first five communities, then counting the rest", () => {
  assert.equal(
    said(["Los Angeles", "Irvine", "Tucson", "Phoenix", "Irvine", "Dallas", "Austin", "Miami"]),
    "Los Angeles, Irvine, Tucson, Phoenix, Dallas and 2 more.",
  );
  assert.equal(said(["Toronto", "Vancouver"]), "Toronto and Vancouver.");
  assert.equal(said(["Sydney"]), "Sydney.");
});

test("an area of many countries says each community's country in brackets", () => {
  assert.equal(
    said([placed("Riyadh", "Saudi Arabia"), placed("Dubai", "United Arab Emirates")]),
    "Riyadh (Saudi Arabia) and Dubai (United Arab Emirates).",
  );
  assert.equal(placed("Somewhere", ""), "Somewhere");
});

test("an area with no place says nothing", () => {
  assert.equal(areaSummary([]), null);
  assert.equal(areaSummary([""]), null);
});

test("the rest are counted apart, so a page can link them", () => {
  assert.deepEqual(areaSummary(["A", "B", "C", "D", "E", "F", "G"]), {
    before: "A, B, C, D, E and ",
    more: 2,
    after: ".",
  });
});
