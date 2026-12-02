import assert from "node:assert/strict";
import { test } from "node:test";
import { isReligion, RELIGIONS, religionLabel } from "./religions.ts";

test("Submitter leads the religions, each with one key", () => {
  assert.equal(RELIGIONS[0].key, "submitter");
  assert.equal(new Set(RELIGIONS.map((r) => r.key)).size, RELIGIONS.length);
});

test("a stored religion reads as its words, and nothing else is one", () => {
  assert.equal(religionLabel("agnostic_atheist"), "Agnostic or atheist");
  assert.equal(religionLabel(null), null);
  assert.equal(isReligion("bahai"), true);
  assert.equal(isReligion("Bahai"), false);
});
