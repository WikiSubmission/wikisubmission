import assert from "node:assert/strict";
import { test } from "node:test";
import { UI_COPY } from "./copy.ts";

// The voice rules: no exclamation marks, and no en or em dash, spelled by code point so this file
// holds none either.
const BARRED = new RegExp(`[!${String.fromCharCode(0x2013, 0x2014)}]`);

test("every entry says something, in the house voice", () => {
  for (const [key, value] of Object.entries(UI_COPY)) {
    const words =
      typeof value === "function" ? (value as (...args: unknown[]) => string)(3, 4) : value;
    assert.ok(words.trim().length > 0, key);
    assert.doesNotMatch(words, BARRED, key);
  }
});
