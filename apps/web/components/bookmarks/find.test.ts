import assert from "node:assert/strict";
import { test } from "node:test";
import { findWords, holdsEvery } from "./find.ts";

test("the words typed lose a tag's mark and their case", () => {
  assert.deepEqual(findWords("  #Prayer  Mercy "), ["prayer", "mercy"]);
  assert.deepEqual(findWords(""), []);
});

test("every word must be somewhere among the row's fields", () => {
  const fields = ["2:255", "God: there is no other god besides Him", "Read at night", "prayer"];
  assert.equal(holdsEvery(findWords("god night"), fields), true);
  assert.equal(holdsEvery(findWords("#prayer"), fields), true);
  assert.equal(holdsEvery(findWords("god mercy"), fields), false);
  assert.equal(holdsEvery([], fields), true);
});

test("marks are set aside on both sides", () => {
  assert.equal(holdsEvery(findWords("sura"), ["Sūra 2"]), true);
});
