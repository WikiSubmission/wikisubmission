import assert from "node:assert/strict";
import { test } from "node:test";
import { GeocodingLimit } from "./limit.ts";

test("paid lookups are capped per caller and across the process, then recover", () => {
  const limit = new GeocodingLimit();
  for (let i = 0; i < 6; i++) assert.equal(limit.take("one", 0), true);
  assert.equal(limit.take("one", 100), false);
  for (let i = 0; i < 54; i++) assert.equal(limit.take(`other-${i}`, 100), true);
  assert.equal(limit.take("new", 100), false);
  assert.equal(limit.take("one", 60000), true);
});
