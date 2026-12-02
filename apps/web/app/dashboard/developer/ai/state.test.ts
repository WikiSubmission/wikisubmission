import assert from "node:assert/strict";
import { test } from "node:test";
import { documentPattern, toneAt } from "./state.ts";

test("a section takes its tone by its place, and the tones come round again", () => {
  assert.equal(toneAt(0), "indigo");
  assert.equal(toneAt(6), "indigo");
  assert.notEqual(toneAt(1), toneAt(2));
});

test("a document search keeps what titles and keys are written with, and nothing that ends it", () => {
  assert.equal(documentPattern("Quran, Hadith, and Islam"), '"*Quran, Hadith, and Islam*"');
  assert.equal(documentPattern("talks/1985.md"), '"*talks/1985.md*"');
  assert.equal(documentPattern('a"),title.eq.(x'), '"*a),title.eq.(x*"');
  assert.equal(documentPattern("100% * \\"), '"*100*"');
  assert.equal(documentPattern('  "*%  '), null);
});
