import assert from "node:assert/strict";
import { test } from "node:test";
import { trendTicks, valueTicks } from "./trend-ticks.ts";

test("the axis keeps today, including a single report or a very narrow card", () => {
  assert.deepEqual(trendTicks(0, 300, 50, 90), []);
  assert.deepEqual(trendTicks(1, 300, 50, 90), [0]);
  assert.deepEqual(trendTicks(7, 110, 50, 90), [6]);
  assert.deepEqual(trendTicks(7, 900, 50, 90), [0, 1, 2, 3, 4, 5, 6]);
});
test("guides land on actual days and leave room for the full final date", () => {
  for (const n of [2, 3, 7, 14, 30, 90, 365, 6000]) {
    for (const width of [180, 260, 320, 400, 670, 1200]) {
      const ticks = trendTicks(n, width, 60, 100);
      assert.equal(ticks[0], 0);
      assert.equal(ticks.at(-1), n - 1);
      let edge = 0;
      for (const i of ticks) {
        assert.ok(Number.isInteger(i));
        const center = (width * i) / (n - 1);
        const left = i === 0 ? 0 : i === n - 1 ? width - 100 : center - 30;
        assert.ok(left >= edge - 1e-6);
        edge = left + (i === n - 1 ? 100 : 60);
      }
      if (n >= 7 && width >= 320) assert.ok(ticks.length >= 3);
    }
  }
});

test("value guides keep small counts, balances and flat series distinct", () => {
  assert.deepEqual(valueTicks(0, 0), [0]);
  assert.deepEqual(valueTicks(0, 1), [0, 1]);
  assert.deepEqual(valueTicks(0, 127), [0, 64, 127]);
  assert.deepEqual(valueTicks(3010, 3016), [3010, 3013, 3016]);
  assert.deepEqual(valueTicks(42, 42), [42]);
});
