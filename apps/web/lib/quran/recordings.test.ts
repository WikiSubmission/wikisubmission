import assert from "node:assert/strict";
import { test } from "node:test";
import { missing, recordings } from "./recordings.ts";

test("gaps within and between suras, including the opening", () => {
  const rows = [{ chapter_number: 2, verses: [0, 2] }];
  assert.equal(missing(rows, { chapter: 2, verse: 0 }), false);
  assert.equal(missing(rows, { chapter: 2, verse: 1 }), true);
  assert.equal(missing(rows, { chapter: 3, verse: 2 }), true);
  assert.equal(missing([], { chapter: 2, verse: 1 }), true);
  assert.equal(missing(null, { chapter: 2, verse: 1 }), false);
});
test("share a pending read only for the same voice, retry after failure", async () => {
  let calls = 0;
  const read = recordings(async (id) => {
    calls++;
    if (id === "b" && calls === 2) throw Error("offline");
    return [{ chapter_number: 2, verses: [calls] }];
  });
  const first = read("a");
  assert.equal(read("a"), first);
  assert.equal(await read("b"), null);
  assert.equal(missing(await read("b"), { chapter: 2, verse: 3 }), false);
  assert.equal(missing(await first, { chapter: 2, verse: 1 }), false);
});
