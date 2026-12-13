import assert from "node:assert/strict";
import { test } from "node:test";
import { bookEdition, bookHref } from "./edition.ts";
import { plainState } from "./href.ts";

test("the book follows the translation, and the Arabic when it is on the page", () => {
  const turkish = { ...plainState, primary: "turkish" as const };
  assert.deepEqual(bookEdition({ ...turkish, arabic: true }, false), {
    language: "turkish",
    arabic: true,
  });
  assert.deepEqual(bookEdition({ ...turkish, arabic: false }, false), {
    language: "turkish",
    arabic: false,
  });
});

test("in Reading the Arabic is in the book when the original is read or set beside it", () => {
  // The switch for the Arabic with each verse is not Reading's, so it does not count there.
  assert.equal(bookEdition({ ...plainState, arabic: true, original: false }, true).arabic, false);
  assert.equal(bookEdition({ ...plainState, arabic: false, original: true }, true).arabic, true);
  assert.equal(bookEdition({ ...plainState, arabic: false, pairs: ["arabic"] }, true).arabic, true);
  assert.equal(
    bookEdition({ ...plainState, arabic: false, pairs: ["french"] }, true).arabic,
    false,
  );
});

test("the other translations on the page are not in the book", () => {
  assert.deepEqual(bookEdition({ ...plainState, arabic: false, also: ["french"] }, false), {
    language: "english",
    arabic: false,
  });
});

test("an edition's address is its key and ends as the file it is", () => {
  assert.equal(bookHref({ language: "english", arabic: false }), "/quran/book/english.pdf");
  assert.equal(bookHref({ language: "urdu", arabic: true }), "/quran/book/urdu+arabic.pdf");
});
