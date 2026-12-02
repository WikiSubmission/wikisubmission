import assert from "node:assert/strict";
import { test } from "node:test";
import { creditLine, isNew } from "./index.ts";

const day = 86_400_000;
const today = Date.parse("2026-10-14T15:00:00Z");

test("a track is new from its release through the next seven days", () => {
  assert.equal(isNew("2026-10-14", today), true);
  assert.equal(isNew("2026-10-07", today), true);
  assert.equal(isNew("2026-10-06", today), false);
  assert.equal(isNew("2026-10-15", today), false);
  assert.equal(isNew(null, today), false);
  assert.equal(isNew("2026-10-07", today + day), false);
});

test("a credit line joins the last two with an ampersand", () => {
  assert.equal(creditLine([{ name: "A" }]), "A");
  assert.equal(creditLine([{ name: "A" }, { name: "B" }]), "A & B");
  assert.equal(creditLine([{ name: "A" }, { name: "B" }, { name: "C" }]), "A, B & C");
});
