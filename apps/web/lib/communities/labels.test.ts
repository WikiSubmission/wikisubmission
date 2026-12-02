import assert from "node:assert/strict";
import { test } from "node:test";
import { placeOf } from "./labels.ts";

const at = (name: string, locality: string, region: string) => ({ name, locality, region });

test("a community's page says where it is under its name, without repeating it", () => {
  assert.equal(placeOf(at("Virginia", "Fairfax", "Virginia")), "Fairfax, Virginia");
  assert.equal(placeOf(at("Provo / Orem", "Orem", "Utah")), "Orem, Utah");
  assert.equal(placeOf(at("Los Angeles", "Los Angeles", "California")), "California");
  assert.equal(placeOf(at("New York City", "New York", "New York")), "New York");
  assert.equal(placeOf(at("Istanbul", "Istanbul", "Istanbul")), "");
  assert.equal(placeOf(at("Orange County", "", "California")), "California");
});
