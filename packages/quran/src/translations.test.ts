import assert from "node:assert/strict";
import { test } from "node:test";
import { VERSE_LANGUAGES } from "@ws/db/contract";
import { TRANSLATIONS } from "./translations.ts";

test("every translation a reader may read is one the chat's cards can be marked in", () => {
  assert.deepEqual(Object.keys(VERSE_LANGUAGES).sort(), Object.keys(TRANSLATIONS).sort());
});
