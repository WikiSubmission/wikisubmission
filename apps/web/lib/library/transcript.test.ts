import assert from "node:assert/strict";
import { test } from "node:test";
import { currentCue } from "./transcript.ts";

const cues = [0, 4.5, 10, 30].map((start, position) => ({ position, body: "", start }));

test("the line being said is the last that has started", () => {
  assert.equal(currentCue(cues, 0), 0);
  assert.equal(currentCue(cues, 4.4), 0);
  assert.equal(currentCue(cues, 4.5), 1);
  assert.equal(currentCue(cues, 29), 2);
  assert.equal(currentCue(cues, 600), 3);
});

test("before the first line, or with none, no line", () => {
  assert.equal(currentCue([{ position: 0, body: "", start: 2 }], 1), -1);
  assert.equal(currentCue([], 5), -1);
});
