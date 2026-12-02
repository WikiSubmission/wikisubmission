import assert from "node:assert/strict";
import { test } from "node:test";
import { matchesSearch } from "./search-match.ts";

test("search matches all words across a record's fields", () => {
  assert.equal(matchesSearch("Los Angeles California United States", "united angeles"), true);
  assert.equal(matchesSearch("Los Angeles California United States", "angeles texas"), false);
  assert.equal(matchesSearch("Los Angeles", "   "), true);
});
