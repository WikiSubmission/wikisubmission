import assert from "node:assert/strict";
import { test } from "node:test";
import { COMMUNITY_ID, communityId } from "./community-id.ts";

test("two or more words give their initials, one word gives itself", () => {
  assert.equal(communityId("Los Angeles"), "la");
  assert.equal(communityId("Salt Lake City"), "slc");
  assert.equal(communityId("Orange County"), "oc");
  assert.equal(communityId("Dubai"), "dubai");
  assert.equal(communityId("Toronto"), "toronto");
});

test("the id is folded to ASCII, starts with a letter, and fits the shape", () => {
  for (const name of ["Zürich", "São Paulo", "1st Street", "Saint-Étienne", "Montréal"]) {
    assert.match(communityId(name), COMMUNITY_ID, name);
  }
  assert.equal(communityId("Zürich"), "zurich");
  assert.equal(communityId("1st Street"), "c1s");
});

test("a taken id takes the next free number", () => {
  assert.equal(communityId("Los Angeles", ["la"]), "la2");
  assert.equal(communityId("Los Angeles", ["la", "la2"]), "la3");
  assert.equal(communityId("WikiSubmission"), "wikisubmission");
  const long = "a".repeat(40);
  assert.equal(communityId(long), "a".repeat(32));
  assert.equal(communityId(long, ["a".repeat(32)]), `${"a".repeat(31)}2`);
});
