import assert from "node:assert/strict";
import { test } from "node:test";
import { answerSplit } from "./ai-usage.ts";
import { runningTrend, trendPeriods, trendSeries } from "./trend.ts";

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

const series = Array.from({ length: 100 }, (_, i) => ({
  key: new Date(Date.UTC(2025, 11, 1 + i)).toISOString().slice(0, 10),
  text: "1 account",
  label: String(i),
  value: 1,
}));
test("a selected range keeps earlier registrations but starts activity totals at zero", () => {
  assert.equal(trendSeries(series, 7, true, true)[0]?.value, 94);
  assert.equal(trendSeries(series, 7, true, false).at(-1)?.value, 7);
  assert.equal(trendSeries(series, 7, false, true).length, 7);
});
test("only complete history offers YTD and all time", () => {
  const ranges = trendPeriods(series, true);
  assert.deepEqual(
    ranges.map((r) => r.label),
    ["7d", "14d", "30d", "90d", "YTD", "All time"],
  );
  assert.equal(ranges.find((r) => r.label === "YTD")?.days, 69);
  assert.deepEqual(
    trendPeriods(series.slice(-30), false).map((r) => r.label),
    ["7d", "14d", "30d"],
  );
  assert.deepEqual(trendPeriods([], false), []);
});
test("answers predating the counters remain unclassified", () => {
  assert.equal(
    answerSplit([
      { answers: 5, member_answers: 0, guest_answers: 0 },
      { answers: 3, member_answers: 1, guest_answers: 2 },
    ]),
    "Signed in 1 · Guest 2 · Unclassified 5",
  );
});
