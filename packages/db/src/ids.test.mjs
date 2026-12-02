import assert from "node:assert/strict";
import { test } from "node:test";
import { isUuid } from "./ids.ts";

test("a key is a UUID, and a count or a name is not", () => {
  assert.equal(isUuid("01a11a95-6ced-7564-9779-1826028ce90c"), true);
  assert.equal(isUuid("14"), false);
  assert.equal(isUuid(14), false);
  assert.equal(isUuid("la"), false);
});
