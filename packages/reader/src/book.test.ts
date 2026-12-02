import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { chapterOf, splitInitial } from "./book.ts";

describe("chapterOf", () => {
  test("reads the sura from a verse key", () => {
    assert.equal(chapterOf("2:255"), 2);
    assert.equal(chapterOf("114:6"), 114);
  });

  // A note's links resolve against this sura, so an id that names none must not pass for sura 1.
  test("is 0 for an id that names no sura", () => {
    assert.equal(chapterOf(""), 0);
    assert.equal(chapterOf("introduction"), 0);
  });
});

describe("splitInitial", () => {
  test("drops the first letter of a cased script", () => {
    assert.deepEqual(splitInitial("In the name of God"), ["I", "n the name of God"]);
    assert.deepEqual(splitInitial("Ελληνικά"), ["Ε", "λληνικά"]);
  });

  // The quote opens the line with its letter, so it is set at the initial's size too.
  test("keeps an opening quote with its letter", () => {
    assert.deepEqual(splitInitial("“Say, …"), ["“S", "ay, …"]);
    assert.deepEqual(splitInitial('"Read"'), ['"R', 'ead"']);
  });

  test("leaves a joined script and a line without a letter plain", () => {
    assert.equal(splitInitial("بسم الله"), null);
    assert.equal(splitInitial("19"), null);
    assert.equal(splitInitial(""), null);
  });
});
