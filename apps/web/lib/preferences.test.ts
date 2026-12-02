import assert from "node:assert/strict";
import { test } from "node:test";
import { GROUPS, PREFERENCES } from "./preferences.ts";

test("every setting belongs to a group and has a key the database accepts", () => {
  for (const p of PREFERENCES) {
    const group = p.key.split(".")[0];
    assert.ok(group && group in GROUPS, `${p.key} is in no group`);
    assert.match(p.key, /^[a-z][a-z0-9.-]*$/);
  }
});
