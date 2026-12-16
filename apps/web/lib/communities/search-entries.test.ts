import assert from "node:assert/strict";
import { test } from "node:test";
import type { PublicCommunity, Vicinity } from "./index";
import { communityEntries } from "./search-entries.ts";

const place = (id: string, name: string, vicinity: string | null) =>
  ({ id, name, locality: name, region: "California", country: "US", vicinity }) as PublicCommunity;
const bay = { id: "san-francisco-bay-area", title: "San Francisco Bay Area" } as Vicinity;
const la = { id: "greater-los-angeles", title: "Greater Los Angeles" } as Vicinity;
const rows = [
  place("campbell", "Campbell", bay.id),
  place("losangeles", "Los Angeles", la.id),
  place("orange", "Orange County", la.id),
];
const entry = (name: string) => communityEntries(rows, [], [bay, la]).find((e) => e.name === name);

test("a vicinity is found by the name its card has, opening what the card opens", () => {
  assert.equal(entry("San Francisco Bay Area")?.href, "/communities/campbell");
  assert.equal(entry("San Francisco Bay Area")?.place, "Campbell, CA");
  assert.equal(entry("Greater Los Angeles")?.href, "/communities/greater-los-angeles");
});

test("its places are still found by their own names", () => {
  assert.equal(entry("Orange County")?.href, "/communities/orange");
});
