import assert from "node:assert/strict";
import { test } from "node:test";
import { allowanceReset } from "./allowance-reset.ts";

test("reset countdown uses the local clock and stays clear near midnight", () => {
  const reset = "2026-10-09T00:00:00Z";
  const at = (time: string) => allowanceReset(reset, Date.parse(time), "America/Los_Angeles");
  assert.equal(at("2026-10-08T18:57:00Z"), "in 5h 3m, 5 PM PDT");
  assert.equal(at("2026-10-08T23:57:00Z"), "in 3m, 5 PM PDT");
  assert.equal(at("2026-10-08T23:59:30Z"), "in <1m, 5 PM PDT");
  assert.equal(at(reset), "now, 5 PM PDT");
});
