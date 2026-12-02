import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { type ChapterSummary, plainState, type ReaderState } from "./href.ts";
import { suggestionsFor } from "./suggestions.ts";

const chapters: ChapterSummary[] = [
  { number: 1, title: "The Key", transliterated: "Al-Fatehah", verses: 7 },
  { number: 2, title: "The Heifer", transliterated: "Al-Baqarah", verses: 286 },
  { number: 36, title: "Y.S.", transliterated: "Ya-Seen", verses: 83 },
];
const appendices = [
  { number: 1, title: "One of the Great Miracles" },
  { number: 19, title: "Hadith & Sunna: Satan's Hypocritical Inventions" },
];
const inSura = (chapter: number): ReaderState => ({
  ...plainState,
  route: { kind: "chapter", chapter },
});
const hrefs = (q: string, state: ReaderState = plainState) =>
  suggestionsFor(q, state, chapters, appendices).map((s) => s.href);

describe("what Enter opens", () => {
  test("a verse key opens the verse, then its sura", () => {
    assert.deepEqual(hrefs("2:255"), ["/quran/2?verse=255", "/quran/2"]);
    assert.deepEqual(hrefs("2 255"), ["/quran/2?verse=255", "/quran/2"]);
  });

  test("a key past the sura's last verse opens the sura", () => {
    assert.deepEqual(hrefs("2:300"), ["/quran/2"]);
    assert.deepEqual(hrefs("2:280-999"), ["/quran/2"]);
    assert.deepEqual(hrefs("2:280-286"), ["/quran/2?verse=280", "/quran/2"]);
  });

  test("a number is a sura and, inside a sura, that verse of it", () => {
    assert.deepEqual(hrefs("36", inSura(2)), ["/quran/36", "/quran/2?verse=36"]);
    assert.deepEqual(hrefs("36", inSura(1)), ["/quran/36"]);
    assert.deepEqual(hrefs("36"), ["/quran/36"]);
  });

  test("a number past the last sura is a verse of the open sura", () => {
    assert.deepEqual(hrefs("255", inSura(2)), ["/quran/2?verse=255"]);
  });

  test("a number nothing names searches the text", () => {
    assert.equal(suggestionsFor("255", plainState, chapters, appendices)[0]?.id, "search");
    assert.equal(suggestionsFor("300", inSura(2), chapters, appendices)[0]?.id, "search");
  });

  test("an appendix by number opens it alone", () => {
    assert.deepEqual(hrefs("appendix 19"), ["/quran/appendices/19"]);
  });

  test("words search the Quran first, then in the open sura", () => {
    assert.deepEqual(
      suggestionsFor("mercy", inSura(2), chapters, appendices).map((s) => s.id),
      ["search", "here"],
    );
    assert.equal(hrefs("mercy")[0], "/quran/search?q=mercy");
  });

  test("names list the suras and documents they match", () => {
    assert.ok(hrefs("heifer").includes("/quran/2"));
    assert.ok(hrefs("intro").includes("/quran/introduction"));
    assert.ok(hrefs("hadith").includes("/quran/appendices/19"));
  });

  test("nothing typed offers nothing", () => {
    assert.deepEqual(hrefs("  "), []);
  });
});
