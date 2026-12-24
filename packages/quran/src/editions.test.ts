import assert from "node:assert/strict";
import { test } from "node:test";
import { editionKey, editionLabel, editionOf } from "./editions.ts";

test("an edition's key is its language, then the Arabic when it stands with it", () => {
  assert.equal(editionKey({ language: "english", arabic: false }), "english");
  assert.equal(editionKey({ language: "turkish", arabic: true }), "turkish+arabic");
  assert.equal(
    editionKey({ language: "english", beside: "french", arabic: true }),
    "english+french+arabic",
  );
});

test("a key names an edition, or none", () => {
  assert.deepEqual(editionOf("english"), { language: "english", arabic: false });
  assert.deepEqual(editionOf("urdu+arabic"), { language: "urdu", arabic: true });
  assert.deepEqual(editionOf("english+turkish"), {
    language: "english",
    beside: "turkish",
    arabic: false,
  });
  for (const key of [
    "",
    "arabic",
    "klingon",
    "english+english",
    "english+klingon",
    "english+turkish+french",
    "english+arabic+arabic",
    "English",
  ])
    assert.equal(editionOf(key), null, key);
});

test("a key and its edition say the same thing both ways", () => {
  for (const key of ["french", "french+arabic", "english+french"]) {
    const edition = editionOf(key);
    assert.ok(edition);
    assert.equal(editionKey(edition), key);
  }
});

test("an edition is called by its language, and says when the Arabic is with it", () => {
  assert.equal(editionLabel({ language: "english", arabic: false }), "English");
  assert.equal(editionLabel({ language: "persian", arabic: true }), "Persian with Arabic");
  assert.equal(
    editionLabel({ language: "english", beside: "french", arabic: true }),
    "English and French with Arabic",
  );
});
