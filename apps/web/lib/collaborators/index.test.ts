import assert from "node:assert/strict";
import { test } from "node:test";
import { emailsOf, peopleNamed } from "./index.ts";

test("addresses are read from what was typed, each once", () => {
  assert.deepEqual(emailsOf(" Ann@Example.org, bo@example.org;ann@example.org "), [
    "ann@example.org",
    "bo@example.org",
  ]);
  assert.deepEqual(emailsOf(""), []);
});

test("one that is no address refuses them all", () => {
  assert.equal(emailsOf("ann@example.org, Bo"), null);
  assert.equal(emailsOf("ann@example"), null);
});

test("someone with an account is not listed again by name", () => {
  const ann = { name: "Ann", avatar: "a.png" };
  assert.deepEqual(peopleNamed([ann], ["ann", "Bo"]), [ann, { name: "Bo", avatar: null }]);
});
