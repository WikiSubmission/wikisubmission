import assert from "node:assert/strict";
import { test } from "node:test";
import { codeOf, isUuid, namedBy } from "./ids.ts";

test("a key is a UUID, and a count or a name is not", () => {
  assert.equal(isUuid("01a11a95-6ced-7564-9779-1826028ce90c"), true);
  assert.equal(isUuid("14"), false);
  assert.equal(isUuid(14), false);
  assert.equal(isUuid("la"), false);
});

test("a code is capitals and digits led by a letter, however it is typed", () => {
  assert.equal(codeOf("M4X7QT"), "M4X7QT");
  assert.equal(codeOf("m4x7qt"), "M4X7QT");
  assert.equal(codeOf("CMJGCJ39"), "CMJGCJ39");
  for (const other of ["4MX7QT", "M4X7Q", "M4X7QTB", "M4X0QT", "MAX7QT", "recent", ""])
    assert.equal(codeOf(other), null);
});

test("an address names a record by its code or, from before codes, its id", () => {
  assert.deepEqual(namedBy("m4x7qt"), { by: "code", key: "M4X7QT" });
  const id = "01a11a95-6ced-7564-9779-1826028ce90c";
  assert.deepEqual(namedBy(id), { by: "id", key: id });
  assert.equal(namedBy("nope"), null);
});
