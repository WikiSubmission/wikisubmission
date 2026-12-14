import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { foldedSpans, foldForSearch } from "./search-fold.ts";

const { cases } = JSON.parse(
  readFileSync(new URL("./search-fold.json", import.meta.url), "utf8"),
) as {
  cases: Array<{ text: string; folded: string; why: string }>;
};

test("search folds text as the database does, for every shared case", () => {
  for (const c of cases) assert.equal(foldForSearch(c.text), c.folded, c.why);
});

test("a term is marked whatever case or quotes the text writes it in", () => {
  const text = "“Light upon light” and İbrahim’s light";
  const marked = foldedSpans(text, ["light", "ibrahim's"]).map(([a, b]) => text.slice(a, b));
  assert.deepEqual(marked, ["Light", "light", "İbrahim’s", "light"]);
  assert.deepEqual(foldedSpans("no match here", ["mercy"]), []);
});
