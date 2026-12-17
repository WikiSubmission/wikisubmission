import assert from "node:assert/strict";
import test from "node:test";
import { versePosition } from "./verse-position.ts";

test("the reading line follows jumps in either direction and keeps the first verse above the text", () => {
  for (const count of [1, 7, 286]) {
    for (let previous = -1; previous < count; previous++) {
      for (let line = -1; line < count; line++) {
        assert.equal(
          versePosition(count, (i) => i <= line, previous),
          Math.max(0, line),
        );
      }
    }
  }
});

test("scrolling within a verse measures only that verse and the next", () => {
  const reads: number[] = [];
  const position = versePosition(
    286,
    (i) => {
      reads.push(i);
      return i <= 254;
    },
    254,
  );
  assert.equal(position, 254);
  assert.deepEqual(reads, [254, 255]);
});
