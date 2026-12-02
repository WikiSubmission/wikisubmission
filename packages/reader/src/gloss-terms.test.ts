import assert from "node:assert/strict";
import { test } from "node:test";
import { glossTerms } from "./gloss-terms.ts";

test("a gloss is found in the English without its helpers, punctuation or joining word", () => {
  assert.deepEqual(glossTerms("(of) God,"), ["God"]);
  assert.deepEqual(glossTerms("And they said"), ["And they said", "they said"]);
  assert.deepEqual(glossTerms("the righteous [ones]."), ["the righteous"]);
});

test("a word too short to find, or none, marks nothing", () => {
  assert.deepEqual(glossTerms("He"), []);
  assert.deepEqual(glossTerms(null), []);
});
