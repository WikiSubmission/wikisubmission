import assert from "node:assert/strict";
import { test } from "node:test";
import {
  aheadOf,
  DEFAULT_SETTINGS,
  dayStanding,
  dollarsOf,
  liveJobs,
  overviewOf,
  regenerateNote,
  windowDays,
} from "./writers.ts";

test("an overview reads the database's answer, defaults standing in for what is missing", () => {
  const read = overviewOf({
    settings: { enabled: false, ahead: 10, daily_dollars: "2.50" },
    spent_today: 0.4123,
    jobs: [
      {
        id: "a",
        target: "2026-11-25",
        reason: "request",
        note: "Lighter",
        status: "queued",
        requested_by: "u",
        cost_usd: 0,
        detail: "",
        created_at: "2026-11-23T10:00:00Z",
        started_at: null,
        finished_at: null,
      },
      { id: "b", target: "2026-11-24", status: "nonsense" },
    ],
  });
  assert.deepEqual(read.settings, { enabled: false, ahead: 10, dailyDollars: 2.5 });
  assert.equal(read.spentToday, 0.4123);
  assert.equal(read.jobs.length, 1);
  assert.equal(read.jobs[0]?.reason, "request");
  assert.deepEqual(overviewOf(null).settings, DEFAULT_SETTINGS);
});

test("each target's live job is its newest queued or running one", () => {
  const job = (id: string, target: string, status: "queued" | "running" | "done") =>
    overviewOf({ jobs: [{ id, target, status }] }).jobs[0] as NonNullable<
      ReturnType<typeof overviewOf>["jobs"][number]
    >;
  const live = liveJobs([
    job("1", "2026-11-24", "running"),
    job("2", "2026-11-24", "done"),
    job("3", "2026-11-25", "done"),
  ]);
  assert.equal(live.get("2026-11-24")?.id, "1");
  assert.equal(live.has("2026-11-25"), false);
});

test("the window runs from yesterday to the days ahead", () => {
  assert.deepEqual(windowDays("2026-11-30", 2), [
    "2026-11-29",
    "2026-11-30",
    "2026-12-01",
    "2026-12-02",
  ]);
  assert.deepEqual(windowDays("2026-11-30", 0), ["2026-11-29", "2026-11-30"]);
});

test("a day is past before yesterday, open to tomorrow, and ahead after", () => {
  assert.equal(dayStanding("2026-11-21", "2026-11-23"), "past");
  assert.equal(dayStanding("2026-11-22", "2026-11-23"), "open");
  assert.equal(dayStanding("2026-11-24", "2026-11-23"), "open");
  assert.equal(dayStanding("2026-11-25", "2026-11-23"), "ahead");
});

test("the dialog says a day may be read, and that a person's edits go", () => {
  assert.match(regenerateNote({ standing: "past", edited: false, status: null }), /is past/);
  assert.match(regenerateNote({ standing: "open", edited: true, status: null }), /may already/);
  assert.match(regenerateNote({ standing: "open", edited: true, status: null }), /edits/);
  assert.match(regenerateNote({ standing: "ahead", edited: false, status: "queued" }), /note/);
  assert.equal(regenerateNote({ standing: "ahead", edited: false, status: null }), "");
});

test("settings are read as typed, within the database's bounds", () => {
  assert.equal(aheadOf(" 14 "), 14);
  assert.equal(aheadOf("61"), null);
  assert.equal(aheadOf("1.5"), null);
  assert.equal(dollarsOf("$3"), 3);
  assert.equal(dollarsOf("2.50"), 2.5);
  assert.equal(dollarsOf("101"), null);
  assert.equal(dollarsOf("2.555"), null);
});
