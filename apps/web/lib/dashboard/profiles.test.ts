import assert from "node:assert/strict";
import { test } from "node:test";
import { changedBy, isAccountId, profileName, searchPattern } from "./profiles.ts";

test("an account is named by its display name, then its email's name, then Member", () => {
  assert.equal(profileName({ display_name: "Sam", email: "sam@example.com" }), "Sam");
  assert.equal(profileName({ display_name: "", email: "sam@example.com" }), "sam");
  assert.equal(profileName({ display_name: null, email: null }), "Member");
});

test("only a UUID is an account id", () => {
  assert.equal(isAccountId("6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f"), true);
  for (const id of ["abc", "6f1c2d3e-4b5a-4c6d-8e9f", "6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5fz"]) {
    assert.equal(isAccountId(id), false);
  }
});

test("a search keeps a name or an address and drops the filter's syntax", () => {
  assert.equal(searchPattern("  sam@example.com "), '"*sam@example.com*"');
  assert.equal(searchPattern("Zoë O'Neil"), `"*Zoë O'Neil*"`);
  // The comma, the parenthesis and the quote go; what is left sits inside the quotes.
  assert.equal(searchPattern('a,b),role.eq.admin"'), '"*abrole.eq.admin*"');
  assert.equal(searchPattern("%*\\"), null);
  assert.equal(searchPattern(""), null);
});

test("a change is credited to its account, then the session's name, then where it came from", () => {
  const names = { "a-1": "Sam" };
  const by = (actor: string | null, actor_label: string | null, actor_role: string) =>
    changedBy({ actor, actor_label, actor_role }, names);
  assert.equal(by("a-1", null, "authenticated"), "Sam");
  assert.equal(by("a-2", null, "authenticated"), "An account");
  assert.equal(by(null, "Sarim", "postgres"), "Sarim");
  assert.equal(by(null, null, "service_role"), "A function");
  assert.equal(by(null, null, "supabase_admin"), "A database session");
});
