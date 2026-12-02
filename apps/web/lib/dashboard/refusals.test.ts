import assert from "node:assert/strict";
import { test } from "node:test";
import { GONE, NOT_YOURS, type Refusal, refusalOf, tried } from "./refusals.ts";

const TABLE: ReadonlyArray<Refusal> = [
  ["only a developer", "Only a developer may."],
  ["only", "Never reached by a developer's refusal."],
  NOT_YOURS,
  GONE,
];

test("an error is said by the first row whose words it holds", () => {
  assert.equal(refusalOf({ message: "only a developer changes this" }, TABLE), TABLE[0]?.[1]);
  assert.equal(refusalOf({ message: "only an admin" }, TABLE), TABLE[1]?.[1]);
  assert.equal(refusalOf({ message: "ERROR: not yours to change (P0001)" }, TABLE), NOT_YOURS[1]);
  assert.equal(refusalOf({ message: "no such track" }, TABLE), GONE[1]);
});

test("an error no row knows has no sentence", () => {
  assert.equal(refusalOf({ message: "connection reset" }, TABLE), undefined);
  assert.equal(refusalOf({ message: "Only A Developer" }, [TABLE[0] as Refusal]), undefined);
  assert.equal(refusalOf({ message: "not yours to change" }, []), undefined);
});

test("a save answers as its action did, and a thrown call as not saved", async () => {
  assert.equal(await tried(Promise.resolve(null)), null);
  assert.equal(await tried(Promise.resolve("No such field.")), "No such field.");
  assert.deepEqual(await tried(Promise.resolve({ href: "/x" })), { href: "/x" });
  assert.equal(await tried(Promise.reject(new Error("fetch failed"))), "Not saved.");
});
