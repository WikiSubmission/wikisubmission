import assert from "node:assert/strict";
import { test } from "node:test";
import { firstName } from "./names.ts";

test("a first name keeps its title", () => {
  assert.equal(firstName("Dr. Hesham Tawfik"), "Dr. Hesham");
  assert.equal(firstName("Sarim A."), "Sarim");
  assert.equal(firstName("WikiSubmission Contact"), "WikiSubmission");
});
