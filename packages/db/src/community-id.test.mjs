import assert from "node:assert/strict";
import { test } from "node:test";
import { COMMUNITY_ID, communityId } from "./community-id.ts";

test("the id is the name in full, its words joined by hyphens", () => {
  assert.equal(communityId("Upstate New York"), "upstate-new-york");
  assert.equal(communityId("Los Angeles"), "los-angeles");
  assert.equal(communityId("Dubai"), "dubai");
  assert.equal(communityId("WikiSubmission"), "wikisubmission");
});

test("the id is folded to ASCII, starts with a letter, and fits the shape", () => {
  for (const name of ["Zürich", "São Paulo", "1st Street", "Saint-Étienne", "Montréal", "!!!"]) {
    assert.match(communityId(name), COMMUNITY_ID, name);
  }
  assert.equal(communityId("Zürich"), "zurich");
  assert.equal(communityId("Saint-Étienne"), "saint-etienne");
  assert.equal(communityId("1st Street"), "c1st-street");
});

test("a long name is cut between words, and one long word where it must be", () => {
  assert.equal(
    communityId("The Greater Metropolitan Area of Somewhere"),
    "the-greater-metropolitan-area-of",
  );
  assert.equal(communityId("a".repeat(40)), "a".repeat(32));
});

test("a taken id takes the next free number", () => {
  assert.equal(communityId("Los Angeles", ["los-angeles"]), "los-angeles-2");
  assert.equal(communityId("Los Angeles", ["los-angeles", "los-angeles-2"]), "los-angeles-3");
  const long = "a".repeat(40);
  assert.equal(communityId(long, ["a".repeat(32)]), `${"a".repeat(30)}-2`);
});

test("an id is words of lowercase letters and digits, one hyphen between them", () => {
  for (const id of ["la", "upstate-new-york", "a".repeat(32)]) assert.match(id, COMMUNITY_ID, id);
  for (const id of ["", "-la", "la-", "new--york", "New-York", "1st", "a b", "a".repeat(33)])
    assert.doesNotMatch(id, COMMUNITY_ID, id);
});
