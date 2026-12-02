import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { regionCode } from "./regions.ts";

describe("a region's postal code", () => {
  test("a state, a province and an Australian state are said by their codes", () => {
    assert.equal(regionCode("US", "Ohio"), "OH");
    assert.equal(regionCode("us", " California "), "CA");
    assert.equal(regionCode("CA", "Ontario"), "ON");
    assert.equal(regionCode("AU", "Victoria"), "VIC");
  });

  test("a code belongs to its country, and a region with none is left to be said in full", () => {
    assert.equal(regionCode("CA", "California"), "");
    assert.equal(regionCode("GB", "England"), "");
    assert.equal(regionCode("TR", "İstanbul"), "");
    assert.equal(regionCode("", ""), "");
  });
});
