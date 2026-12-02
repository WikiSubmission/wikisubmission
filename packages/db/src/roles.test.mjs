import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { atLeast, isRole, ROLES } from "./roles.ts";

test("each role holds itself and every role below it, and none above", () => {
  for (const [i, role] of ROLES.entries()) {
    for (const [j, minimum] of ROLES.entries()) {
      assert.equal(atLeast(role, minimum), i >= j, `${role} ${minimum}`);
    }
  }
});

test("a stranger holds no role", () => {
  for (const minimum of ROLES) {
    assert.equal(atLeast(null, minimum), false);
    assert.equal(atLeast(undefined, minimum), false);
  }
});

test("only a role's name is a role", () => {
  assert.equal(isRole("admin"), true);
  assert.equal(isRole("Admin"), false);
  assert.equal(isRole("owner"), false);
  assert.equal(isRole(null), false);
});

// The app ranks by its own list, and a role it does not know reads as member, so a rung missing
// there would demote someone silently.
test("the app's roles are the database's, in rank order", () => {
  const swift = readFileSync(
    new URL("../../../apps/ios/WikiSubmission/Features/Account/Session.swift", import.meta.url),
    "utf8",
  );
  const role = swift.match(/enum Role: String[^{]*\{\s*case ([a-z, ]+)\n/);
  assert.ok(role, "Session.swift declares Profile.Role's cases on one line");
  assert.deepEqual(role[1].split(/,\s*/), [...ROLES]);
});
