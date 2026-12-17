import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { phraseSpan } from "./phrase.ts";

const { cases } = JSON.parse(readFileSync(new URL("./phrase.json", import.meta.url), "utf8")) as {
  cases: Array<{ text: string; phrase: string; found: string | null; why: string }>;
};

test("a phrase is found in its verse by its words, for every shared case", () => {
  for (const c of cases) {
    const span = phraseSpan(c.text, c.phrase);
    assert.equal(span && c.text.slice(...span), c.found, c.why);
  }
});
