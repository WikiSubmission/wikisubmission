import assert from "node:assert/strict";
import { test } from "node:test";
import { resultSheetHref, verseSheetHref } from "./verse-link.ts";
import { quranWork } from "./work.ts";

const origin = "https://wikisubmission.org";
const current = new URL("/about?source=home#beliefs", origin);
const open = (href: string) => verseSheetHref(quranWork, new URL(href, origin), current);

test("a citation keeps the source page, query, and anchor", () => {
  const href = open("/quran/3?verse=64");
  assert.ok(href);
  const result = new URL(href, origin);
  assert.equal(result.pathname, "/about");
  assert.equal(result.searchParams.get("source"), "home");
  assert.equal(result.hash, "#beliefs");
  assert.deepEqual(result.searchParams.getAll("open"), ["verse:3:64"]);
});

test("a citation keeps explicit reading settings", () => {
  const result = new URL(open("/quran/2?verse=255&t=french&arabic=0") ?? "", origin);
  assert.equal(result.searchParams.get("t"), "french");
  assert.equal(result.searchParams.get("arabic"), "0");
});

test("a new verse replaces its peer and retains other sheets", () => {
  const result = verseSheetHref(
    quranWork,
    new URL("/quran/3?verse=64", origin),
    new URL("/?open=verse:2:255&open=sura:2", origin),
  );
  assert.ok(result);
  assert.deepEqual(new URL(result, origin).searchParams.getAll("open"), ["sura:2", "verse:3:64"]);
});

test("ordinary navigation, external links, and malformed citations are untouched", () => {
  for (const href of [
    "/quran",
    "/quran/2",
    "/quran/search?q=mercy",
    "/quran/115?verse=1",
    "/quran/2?verse=0",
    "/quran/2?verse=bad",
    "https://example.org/quran/2?verse=255",
  ]) {
    assert.equal(open(href), null, href);
  }
});

test("a search result opens over its page: a verse in its sura, a document at its block", () => {
  const results = new URL("/search?q=death", origin);
  const result = (href: string) => {
    const opened = resultSheetHref(quranWork, new URL(href, origin), results);
    return opened ? new URL(opened, origin) : null;
  };
  const verse = result("/quran/2?verse=28");
  assert.equal(verse?.pathname, "/search");
  assert.equal(verse?.searchParams.get("q"), "death");
  assert.deepEqual(verse?.searchParams.getAll("open"), ["sura:2:28"]);
  assert.deepEqual(result("/quran/appendices/17?block=4")?.searchParams.getAll("open"), [
    "document:17:4",
  ]);
  assert.deepEqual(result("/quran/introduction")?.searchParams.getAll("open"), ["document:0"]);
  // A verse's About names its own sheet, which rises in place of the sura's.
  assert.deepEqual(result("/quran/74?open=verse:74:30")?.searchParams.getAll("open"), [
    "verse:74:30",
  ]);
  assert.equal(result("/legal/bylaws"), null);
  assert.equal(result("https://example.org/quran/2?verse=28"), null);
});
