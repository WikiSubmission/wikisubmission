import assert from "node:assert/strict";
import { test } from "node:test";
import { libraryTerms, libraryWords, listedLibrary } from "./library.ts";

test("a search keeps letters, digits, spaces and hyphens", () => {
  assert.equal(libraryWords("  Quran, the Final Testament  "), "Quran  the Final Testament");
  assert.equal(libraryWords("Sura 9-128"), "Sura 9-128");
  assert.equal(libraryWords("Résumé القرآن"), "Résumé القرآن");
});

test("PostgREST's filter characters cannot reach the or filter", () => {
  const words = libraryWords("a,title.eq.x),or(author.ilike.*%_\\\"'*");
  assert.doesNotMatch(words, /[,.()%_*\\"':]/);
  assert.equal(words, "a title eq x  or author ilike");
});

test("an empty or missing search is no filter", () => {
  assert.equal(libraryWords(undefined), "");
  assert.equal(libraryWords("   "), "");
  assert.equal(libraryWords("%%%"), "");
});

test("a long search is cut to 100 characters before it is cleaned", () => {
  assert.equal(libraryWords("a".repeat(150)).length, 100);
});

test("a search is matched word by word, whatever its punctuation or order", () => {
  assert.deepEqual(libraryTerms("Quran, Hadith and Islam"), ["quran", "hadith", "and", "islam"]);
  assert.deepEqual(libraryTerms("god's message"), ["god", "s", "message"]);
  assert.deepEqual(libraryTerms("islam  ISLAM quran"), ["islam", "quran"]);
  assert.deepEqual(libraryTerms("%%%"), []);
  assert.equal(libraryTerms("a b c d e f g h i j k l").length, 10);
});

test("the browsing surfaces leave out a section or series set off them", () => {
  const shelf = (slug, visibility = "visible") => ({ slug, visibility, series: [] });
  const sections = [
    { ...shelf("archives"), series: [shelf("sermons"), shelf("audio", "hidden")] },
    shelf("scripture", "hidden"),
    { ...shelf("gone"), series: [shelf("only", "hidden")] },
    shelf("books"),
  ];
  const shown = listedLibrary(sections);
  assert.deepEqual(
    shown.map((s) => [s.slug, s.series.map((x) => x.slug)]),
    [
      ["archives", ["sermons"]],
      ["books", []],
    ],
  );
});

test("a reduced shelf stands in the Library but not on the pages that lead to it", () => {
  const shelf = (slug, visibility = "visible") => ({ slug, visibility, series: [] });
  const sections = [
    { ...shelf("archives"), series: [shelf("sermons"), shelf("audio", "reduced")] },
    shelf("talks", "reduced"),
    { ...shelf("letters"), series: [shelf("old", "reduced")] },
    shelf("books"),
  ];
  const slugs = (front) =>
    listedLibrary(sections, { front }).map((s) => [s.slug, s.series.map((x) => x.slug)]);
  assert.deepEqual(slugs(false), [
    ["archives", ["sermons", "audio"]],
    ["talks", []],
    ["letters", ["old"]],
    ["books", []],
  ]);
  assert.deepEqual(slugs(true), [
    ["archives", ["sermons"]],
    ["books", []],
  ]);
});
