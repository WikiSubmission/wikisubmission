import assert from "node:assert/strict";
import { test } from "node:test";
import { runningTrend } from "./trend.ts";

test("a running trend includes its earlier balance and preserves empty days", () => {
  const daily = [2, 0, 3].map((value, i) => ({
    key: String(i),
    label: String(i),
    text: `${value} sent`,
    value,
  }));
  assert.deepEqual(
    runningTrend(daily, 10).map((bar) => bar.value),
    [12, 12, 15],
  );
  assert.deepEqual(
    runningTrend(daily).map((bar) => bar.value),
    [2, 2, 5],
  );
  assert.equal(runningTrend(daily, 10, true)[0]?.text, "12 accounts");
});
