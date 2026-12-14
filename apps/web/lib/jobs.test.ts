import assert from "node:assert/strict";
import { test } from "node:test";
import { JOBS_STAND_IN_MS, type JobFacts, judgeJobs, standIn } from "./jobs.ts";

const now = Date.parse("2026-10-24T12:00:00Z");
const before = (minutes: number) => new Date(now - minutes * 60_000).toISOString();

/** Notify with nothing waiting and nothing missed. */
const quiet = { oldest_overdue_at: null, missed_today: 0 };

const healthy = (): JobFacts => ({
  now: new Date(now).toISOString(),
  notify: { ...quiet, seen_at: before(1), failed_in_a_row: 0, last_failed_at: null },
  index: { finished_at: before(40), ok: true, documents_only: false, succeeded_at: before(40) },
  suggest: { finished_at: before(9 * 60), ok: true, succeeded_at: before(9 * 60) },
  dump: { finished_at: before(7 * 60), bytes: 250_000_000 },
  offsite: { copied_at: before(6 * 60 + 30) },
  days: {
    today: "2026-10-24",
    first_unready: "2026-10-31",
    week: (["ready", "ready", "ready", "ready", "ready", "ready", "ready"] as const).map(
      (state, i) => ({
        date: `2026-10-${24 + i}`,
        state,
      }),
    ),
    last_ready: "2026-10-30",
  },
});

test("a planner that keeps failing is named though sending works and the worker checks in", () => {
  const facts = healthy();
  const loop = (good: number | null, bad: number | null) => ({
    started_at: before(0),
    succeeded_at: good === null ? null : before(good),
    failed_at: bad === null ? null : before(bad),
  });
  facts.notify.loops = { plan: loop(20, 1), deliver: loop(0, null) };
  let verdict = judgeJobs(facts);
  assert.equal(verdict.down, false);
  assert.deepEqual(verdict.problems, ["notify has not planned in 20 minutes"]);
  facts.notify.loops.plan = loop(90, 1);
  verdict = judgeJobs(facts);
  assert.equal(verdict.down, true);
  // A plan that failed once and then succeeded is no problem at all.
  facts.notify.loops.plan = loop(1, 2);
  assert.deepEqual(judgeJobs(facts).problems, []);
});

test("sending that fails for minutes and email that fails are named, a worker without loops is judged as before", () => {
  const facts = healthy();
  facts.notify.loops = {
    deliver: { started_at: before(0), succeeded_at: before(8), failed_at: before(0) },
  };
  assert.deepEqual(judgeJobs(facts).problems, ["notify's sending has failed for 8 minutes"]);
  facts.notify.loops = {
    mail: { started_at: before(1), succeeded_at: null, failed_at: before(1) },
  };
  assert.deepEqual(judgeJobs(facts).problems, ["notify's email failed"]);
  facts.notify.loops = null;
  assert.deepEqual(judgeJobs(facts).problems, []);
});

test("a notify worker that only logs is down, however recently it checked in", () => {
  const facts = healthy();
  facts.notify.dry_run = true;
  const verdict = judgeJobs(facts);
  assert.equal(verdict.down, true);
  assert.deepEqual(verdict.problems, ["notify is logging, not sending"]);
});

test("every job within its window and succeeding is ok", () => {
  const verdict = judgeJobs(healthy());
  assert.equal(verdict.ok, true);
  assert.deepEqual(verdict.problems, []);
  assert.equal(verdict.jobs.index.at, before(40));
});

test("a stopped notify worker, a stale index and a failed suggestion run are named", () => {
  const facts = healthy();
  facts.notify.seen_at = before(12);
  facts.index = {
    finished_at: before(4 * 60),
    ok: true,
    documents_only: false,
    succeeded_at: before(4 * 60),
  };
  facts.suggest = { finished_at: before(60), ok: false, succeeded_at: before(25 * 60) };
  const verdict = judgeJobs(facts);
  assert.equal(verdict.ok, false);
  assert.equal(verdict.down, true);
  assert.deepEqual(verdict.problems, [
    "notify has not checked in for 12 minutes",
    "the AI index has not finished a run in 4 hours",
    "the suggestions' last run failed",
  ]);
  assert.deepEqual(
    Object.values(verdict.jobs).map((j) => j.ok),
    [false, false, false, true, true, true],
  );
});

test("notify fails on passes failing in a row, not on one hiccup or an old run of them", () => {
  const facts = healthy();
  facts.notify = { ...quiet, seen_at: before(1), failed_in_a_row: 1, last_failed_at: before(1) };
  assert.equal(judgeJobs(facts).ok, true);
  facts.notify = { ...quiet, seen_at: before(1), failed_in_a_row: 4, last_failed_at: before(30) };
  assert.equal(judgeJobs(facts).ok, true);
  facts.notify = { ...quiet, seen_at: before(1), failed_in_a_row: 4, last_failed_at: before(2) };
  assert.deepEqual(judgeJobs(facts).problems, ["notify's last 4 passes failed"]);
});

test("an index run failing only on single documents is left to the dashboard", () => {
  const facts = healthy();
  facts.index = {
    finished_at: before(40),
    ok: false,
    documents_only: true,
    succeeded_at: before(40),
  };
  assert.equal(judgeJobs(facts).ok, true);
  facts.index = {
    finished_at: before(40),
    ok: false,
    documents_only: false,
    succeeded_at: before(100),
  };
  assert.deepEqual(judgeJobs(facts).problems, ["the AI index's last run failed"]);
});

test("a job that never ran is a problem", () => {
  const verdict = judgeJobs({
    now: new Date(now).toISOString(),
    notify: { ...quiet, seen_at: null, failed_in_a_row: 0, last_failed_at: null },
    index: null,
    suggest: null,
    dump: null,
    offsite: { copied_at: null },
    days: {
      today: "2026-10-24",
      first_unready: "2026-10-24",
      week: [{ date: "2026-10-24", state: "missing" }],
      last_ready: null,
    },
  });
  assert.deepEqual(verdict.problems, [
    "notify has never checked in",
    "the AI index has never finished a run",
    "the suggestions have never run",
    "the nightly dump has never been recorded",
    "the copy to R2 has never been recorded",
    "today's Daily reading (2026-10-24) is not written",
  ]);
});

test("a dump that stopped, never ran or came out empty is named", () => {
  const stale = healthy();
  stale.dump = { finished_at: before(30 * 60), bytes: 250_000_000 };
  assert.deepEqual(judgeJobs(stale).problems, ["the nightly dump has not finished in 30 hours"]);
  const never = healthy();
  never.dump = null;
  assert.deepEqual(judgeJobs(never).problems, ["the nightly dump has never been recorded"]);
  const empty = healthy();
  empty.dump = { finished_at: before(60), bytes: 2048 };
  assert.deepEqual(judgeJobs(empty).problems, ["the last dump is only 2048 bytes"]);
  assert.equal(judgeJobs(empty).jobs.dump.ok, false);
});

test("a copy to R2 that stopped while the dumps go on is named on its own", () => {
  const stopped = healthy();
  stopped.offsite = { copied_at: before(3 * 24 * 60) };
  const verdict = judgeJobs(stopped);
  assert.deepEqual(verdict.problems, ["the copy to R2 has not been made in 72 hours"]);
  assert.equal(verdict.jobs.dump.ok, true);
  assert.equal(verdict.jobs.offsite.ok, false);
  const never = healthy();
  never.offsite = { copied_at: null };
  assert.deepEqual(judgeJobs(never).problems, ["the copy to R2 has never been recorded"]);
});

test("a gap in the Daily reading within three days of the earliest reader is an outage", () => {
  const facts = healthy();
  const at = (
    date: string,
    state: "ready" | "missing" | "no_study" | "few_cards",
    edited?: boolean,
  ) => {
    facts.days.week = facts.days.week.map((d) =>
      d.date === date ? { date, state, ...(edited ? { edited } : {}) } : d,
    );
    facts.days.first_unready = date;
  };
  at("2026-10-26", "few_cards");
  facts.days.last_ready = "2026-10-25";
  let verdict = judgeJobs(facts);
  assert.deepEqual(verdict.problems, [
    "the Daily reading for 2026-10-26 is written without its cards",
  ]);
  assert.equal(verdict.down, true);
  assert.deepEqual(verdict.jobs.days, { ok: false, at: "2026-10-25" });
  // At noon UTC the earliest reader is already on the 25th, so the 28th is near enough.
  facts.days.week = healthy().days.week;
  at("2026-10-28", "missing");
  assert.equal(judgeJobs(facts).down, true);
  // Three hours earlier that reader is still on the 24th, and the 28th has time to be written.
  facts.now = new Date(now - 3 * 60 * 60_000).toISOString();
  assert.equal(judgeJobs(facts).ok, true);
  facts.now = new Date(now).toISOString();
  // Past the few days watched, a gap is the writer's to fill in time.
  facts.days.week = healthy().days.week;
  at("2026-10-29", "missing");
  assert.equal(judgeJobs(facts).ok, true);
  at("2026-10-24", "no_study");
  verdict = judgeJobs(facts);
  assert.deepEqual(verdict.problems, [
    "today's Daily reading (2026-10-24) is written without its study",
  ]);
  assert.equal(verdict.down, true);
});

test("an edited day the writer leaves is named as an admin's to fill", () => {
  const facts = healthy();
  facts.days.week = facts.days.week.map((d) =>
    d.date === "2026-10-25" ? { date: d.date, state: "few_cards", edited: true } : d,
  );
  facts.days.first_unready = "2026-10-25";
  assert.deepEqual(judgeJobs(facts).problems, [
    "the Daily reading for 2026-10-25 is written without its cards, and a person edited it, so the writer leaves it to an admin",
  ]);
});

test("a read that fails within the grace answers as the last read did", () => {
  const read = { at: now, body: { ok: true }, status: 200 };
  const answer = standIn(read, now + 2 * 60_000);
  assert.equal(answer.status, 200);
  assert.deepEqual(answer.body, { ok: true });
});

test("a read that fails past the grace, or with none before it, is a 503", () => {
  const read = { at: now, body: { ok: true }, status: 200 };
  assert.equal(standIn(read, now + JOBS_STAND_IN_MS + 1).status, 503);
  assert.equal(standIn(null, now).status, 503);
});

test("a failed run with the job still on time is degraded, not down", () => {
  const facts = healthy();
  facts.suggest = { finished_at: before(60), ok: false, succeeded_at: before(25 * 60) };
  const verdict = judgeJobs(facts);
  assert.equal(verdict.ok, false);
  assert.equal(verdict.down, false);
  assert.deepEqual(verdict.problems, ["the suggestions' last run failed"]);
});

test("a job that runs on time and fails run after run is down past its grace", () => {
  const facts = healthy();
  // Two nights failed: each wrote its finish, and the last good one is 49 hours back.
  facts.suggest = { finished_at: before(60), ok: false, succeeded_at: before(49 * 60) };
  facts.index = {
    finished_at: before(40),
    ok: false,
    documents_only: false,
    succeeded_at: before(7 * 60),
  };
  const verdict = judgeJobs(facts);
  assert.equal(verdict.down, true);
  assert.deepEqual(verdict.problems, [
    "the AI index has not had a run succeed in 7 hours",
    "the suggestions have not had a run succeed in 49 hours",
  ]);
  facts.suggest = { finished_at: before(60), ok: false, succeeded_at: null };
  facts.index = healthy().index;
  assert.deepEqual(judgeJobs(facts).problems, ["the suggestions have never had a run succeed"]);
  assert.equal(judgeJobs(facts).down, true);
});

test("notify checking in while what is due waits is behind, then down", () => {
  const facts = healthy();
  facts.notify.oldest_overdue_at = before(1);
  assert.equal(judgeJobs(facts).ok, true);
  facts.notify.oldest_overdue_at = before(4);
  let verdict = judgeJobs(facts);
  assert.equal(verdict.down, false);
  assert.deepEqual(verdict.problems, ["notify is 4 minutes behind on what is due"]);
  facts.notify.oldest_overdue_at = before(25);
  verdict = judgeJobs(facts);
  assert.equal(verdict.down, true);
  assert.deepEqual(verdict.problems, ["notify has held a due notification for 25 minutes"]);
  assert.equal(verdict.jobs.notify.ok, false);
  // A stopped worker is said to be stopped, not behind.
  facts.notify.seen_at = before(30);
  assert.deepEqual(judgeJobs(facts).problems, ["notify has not checked in for 30 minutes"]);
});

test("notifications gone unsent today are named once they are more than a few", () => {
  const facts = healthy();
  facts.notify.missed_today = 3;
  assert.equal(judgeJobs(facts).ok, true);
  facts.notify.missed_today = 40;
  const verdict = judgeJobs(facts);
  assert.equal(verdict.down, false);
  assert.deepEqual(verdict.problems, ["notify missed 40 notifications today"]);
});
