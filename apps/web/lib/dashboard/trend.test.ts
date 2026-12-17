import assert from "node:assert/strict";
import { test } from "node:test";
import { answerHeadline, answerSplit } from "./ai-usage.ts";
import { completedDayChange, runningTrend, trendPeriods, trendSeries } from "./trend.ts";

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
test("missing sign-in records never become guests", () => {
  assert.equal(answerSplit([{ answers: 12 }]), "Sign-in status unavailable");
  assert.equal(answerHeadline({ answers: 12 }), "Answers today");
  assert.equal(
    answerHeadline({ answers: 12, guest_answers: 12 }),
    "Answers today · 0 from members · 12 from guests",
  );
  assert.equal(
    answerSplit([{ answers: 3 }, { answers: 2, guest_answers: 1, member_answers: 1 }]),
    "1 from members · 1 from guests · 3 with no sign-in record",
  );
});
test("answers predating the counters remain unclassified", () => {
  assert.equal(
    answerSplit([
      { answers: 5, member_answers: 0, guest_answers: 0 },
      { answers: 3, member_answers: 1, guest_answers: 2 },
    ]),
    "1 from members · 2 from guests · 5 with no sign-in record",
  );
});

test("only completed days enter the comparison, even when today has no reports", () => {
  const days = (...values: number[]) =>
    values.map((value, i) => ({
      value,
      key: String(i),
      text: String(value),
      label: `Dec ${i + 15}`,
    }));
  const rise = { up: true, text: "+50%", dates: "Dec 16 vs Dec 15" };
  assert.deepEqual(completedDayChange(days(32, 48, 0)), rise);
  assert.deepEqual(completedDayChange(days(32, 48, 900)), rise);
  assert.deepEqual(completedDayChange(days(10, 5, 20), true), rise);
  assert.deepEqual(completedDayChange(days(12, 0, 7)), { ...rise, up: false, text: "−100%" });
  assert.equal(completedDayChange(days(3, 4)), null);
  for (const base of [0, NaN, 48]) assert.equal(completedDayChange(days(base, 48, 1)), null);
});

test("short activity histories offer a shorter window without inventing dates", () => {
  const labels = (days: number) => trendPeriods(series.slice(-days), false).map((p) => p.label);
  assert.deepEqual(labels(1), ["1d"]);
  assert.deepEqual(labels(4), ["3d", "4d"]);
  assert.deepEqual(labels(7), ["3d", "7d"]);
});
