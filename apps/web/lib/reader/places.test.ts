import assert from "node:assert/strict";
import { test } from "node:test";
import { barAheadOf, barOf } from "./places.ts";
import { quranWork } from "./work.ts";

const lists = {
  chapters: [
    { number: 1, title: "The Key", transliterated: "Al-Faatehah", verses: 7 },
    { number: 2, title: "The Heifer", transliterated: "Al-Baqarah", verses: 286 },
  ],
  appendices: [{ number: 8, title: "The Myth of Intercession" }],
};

test("a sura on its way is named as its page names it, and keeps its row's room", () => {
  const ahead = barAheadOf(quranWork, { kind: "chapter", chapter: 2 }, lists);
  const { title, caption } = barOf(quranWork, {
    kind: "chapter",
    chapter: 2,
    title: "The Heifer",
    verses: 286,
    mode: "verses",
  });
  assert.deepEqual(ahead, { title, caption, row: true });
});

test("a sura the lists do not hold is named by its number alone", () => {
  const ahead = barAheadOf(quranWork, { kind: "chapter", chapter: 3 }, lists);
  assert.equal(ahead.title, "Sura 3");
  assert.equal(ahead.caption, undefined);
});

test("a document on its way is named by its place, then its name, as its picker names it", () => {
  assert.deepEqual(barAheadOf(quranWork, { kind: "appendix", appendix: 8 }, lists), {
    title: "Appendix 8",
    caption: "The Myth of Intercession",
  });
  assert.deepEqual(barAheadOf(quranWork, { kind: "introduction" }, lists), {
    title: "Introduction",
  });
});

test("the suras' page on its way says how many, as it does once it is in", () => {
  assert.deepEqual(
    barAheadOf(quranWork, { kind: "chapters" }, lists),
    barOf(quranWork, { kind: "chapters", count: 2 }),
  );
  assert.deepEqual(barAheadOf(quranWork, { kind: "chapters" }), { title: "Suras" });
});

test("a search, the front page and an address that is no page wait for their page", () => {
  assert.deepEqual(barAheadOf(quranWork, { kind: "search", query: "" }, lists), {});
  assert.deepEqual(barAheadOf(quranWork, { kind: "index" }, lists), {});
  assert.deepEqual(barAheadOf(quranWork, null, lists), {});
});
