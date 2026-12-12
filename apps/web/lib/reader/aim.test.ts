import assert from "node:assert/strict";
import { test } from "node:test";
import { onTheWay } from "./aim.ts";

// Actions floating over a line: the pointer sets out from the line beneath them.
const box = { left: 430, top: 554, right: 570, bottom: 586 };
const from = { x: 500, y: 594 };

test("straight up to the actions, across the line between, is on the way", () => {
  assert.equal(onTheWay({ x: 500, y: 590 }, from, box, 8), true);
  assert.equal(onTheWay({ x: 500, y: 587 }, from, box, 8), true);
});

test("a slanted path from further along the line is on the way", () => {
  const far = { x: 760, y: 606 };
  assert.equal(onTheWay({ x: 700, y: 598 }, far, box, 8), true);
  assert.equal(onTheWay({ x: 620, y: 588 }, far, box, 8), true);
});

test("along the line, or away from the actions, is not", () => {
  const far = { x: 760, y: 606 };
  assert.equal(onTheWay({ x: 700, y: 606 }, far, box, 8), false);
  assert.equal(onTheWay({ x: 780, y: 580 }, far, box, 8), false);
  assert.equal(onTheWay({ x: 500, y: 630 }, from, box, 8), false);
});

test("the actions and the slack around them count, and no further", () => {
  assert.equal(onTheWay({ x: 425, y: 560 }, from, box, 8), true);
  assert.equal(onTheWay({ x: 500, y: 540 }, from, box, 8), false);
  assert.equal(onTheWay({ x: 400, y: 560 }, from, box, 8), false);
});

test("a start in line with a side of the box reaches no further than the box", () => {
  const under = { x: 422, y: 620 };
  assert.equal(onTheWay({ x: 422, y: 600 }, under, box, 8), true);
  assert.equal(onTheWay({ x: 422, y: 500 }, under, box, 8), false);
  assert.equal(onTheWay({ x: 422, y: 660 }, under, box, 8), false);
});
