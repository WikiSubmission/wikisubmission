// The writers without the database or a model: writer_jobs played in memory as its functions
// behave (one live job a target, requests claimed first, a writer off runs requests alone, a claim
// reserving its bound until the finish settles it), and the Daily reading's writer over a store of
// days and a write that asks nothing.
import { assert, assertEquals } from "@std/assert";
import { Tally } from "../write/common.ts";
import {
  bookOf,
  type Line,
  type Plan,
  planOf,
  todayPrompts,
  type writeDay,
} from "../write/today.ts";
import {
  type Job,
  type Jobs,
  type Outcome,
  schedule,
  type Writer,
  type WriterSettings,
  work,
} from "./runner.ts";
import { type DayState, type TodayStore, todayWriter } from "./today.ts";

/** Spends `dollars` on a tally at Opus's $20 a million tokens out. */
const spend = (tally: Tally, dollars: number) =>
  tally.add("claude-opus-5-5", { output_tokens: dollars * 50_000 });

interface Row extends Job {
  status: "queued" | "running" | "done" | "failed";
  cost: number;
  reserved: number;
  detail: string;
  created: number;
  started: string | null;
}

/** writer_jobs and writer_settings in memory, as the migration's functions keep them. */
class FakeJobs implements Jobs {
  rows: Row[] = [];
  settingsRows = new Map<string, WriterSettings>();
  private n = 0;
  constructor(private readonly now: () => Date) {}

  add(writer: string, target: string, reason: Job["reason"], note = "") {
    const id = `job-${++this.n}`;
    this.rows.push({
      id,
      writer,
      target,
      reason,
      note,
      status: "queued",
      cost: 0,
      reserved: 0,
      detail: "",
      created: this.n,
      started: null,
    });
    return id;
  }
  row(target: string) {
    return this.rows.filter((r) => r.target === target).at(-1) as Row;
  }
  settings() {
    return Promise.resolve(new Map(this.settingsRows));
  }
  spentToday(writer: string, today: string) {
    return Promise.resolve(
      this.rows
        .filter((r) => r.writer === writer && r.started && r.started >= `${today}T00:00:00Z`)
        .reduce((s, r) => s + r.cost + r.reserved, 0),
    );
  }
  queue(writer: string, targets: string[]) {
    let queued = 0;
    for (const t of targets) {
      const live = this.rows.some(
        (r) =>
          r.writer === writer &&
          r.target === t &&
          (r.status === "queued" || r.status === "running"),
      );
      if (!live) {
        this.add(writer, t, "schedule");
        queued++;
      }
    }
    return Promise.resolve(queued);
  }
  async claim(bounds: Record<string, number>, scheduled: string[]) {
    const today = this.now().toISOString().slice(0, 10);
    const fits = new Map<string, boolean>();
    for (const [writer, bound] of Object.entries(bounds)) {
      const daily = this.settingsRows.get(writer)?.daily_dollars ?? 3;
      fits.set(writer, (await this.spentToday(writer, today)) + bound <= daily);
    }
    const job = this.rows
      .filter(
        (r) =>
          r.status === "queued" &&
          fits.get(r.writer) === true &&
          (r.reason === "request" || scheduled.includes(r.writer)),
      )
      .sort(
        (a, b) =>
          Number(b.reason === "request") - Number(a.reason === "request") || a.created - b.created,
      )[0];
    if (!job) return null;
    job.status = "running";
    job.started = this.now().toISOString();
    job.detail = "";
    job.reserved = bounds[job.writer] ?? 0;
    return { ...job };
  }
  finish(id: string, o: Outcome & { cost: number }) {
    const r = this.rows.find((x) => x.id === id) as Row;
    r.cost = o.cost;
    if (r.status !== "running") return Promise.resolve(false);
    r.status = o.status;
    r.detail = o.detail;
    r.reserved = 0;
    return Promise.resolve(true);
  }
  hold(writer: string, detail: string) {
    for (const r of this.rows) if (r.writer === writer && r.status === "queued") r.detail = detail;
    return Promise.resolve();
  }
}

/**
 * A writer that spends what each target is priced at, and fails a target named "fails"; each job's
 * ceiling is kept in `ceilings`.
 */
function fakeWriter(
  price: Record<string, number> = {},
  bound = 0.5,
): Writer & { ran: string[]; ceilings: number[] } {
  const ran: string[] = [];
  const ceilings: number[] = [];
  return {
    name: "today",
    bound,
    ran,
    ceilings,
    missing: () => Promise.resolve([]),
    run(job, tally) {
      ran.push(job.target);
      ceilings.push(tally.maxDollars);
      spend(tally, price[job.target] ?? 0.25);
      if (job.target === "fails") throw new Error("Claude answered 500");
      return Promise.resolve({ status: "done", detail: `wrote ${job.target}` });
    },
  };
}

const at = (iso: string) => () => new Date(iso);

Deno.test("the runner claims requests first, then the schedule oldest first", async () => {
  const now = at("2026-12-01T06:00:00Z");
  const jobs = new FakeJobs(now);
  jobs.add("today", "2026-12-03", "schedule");
  jobs.add("today", "2026-12-02", "schedule");
  jobs.add("today", "2026-12-05", "request", "Harder cards.");
  const writer = fakeWriter();
  assertEquals(await work(jobs, [writer], now), 3);
  assertEquals(writer.ran, ["2026-12-05", "2026-12-03", "2026-12-02"]);
  assertEquals(jobs.row("2026-12-05").status, "done");
  assertEquals(jobs.row("2026-12-05").cost, 0.25);
});

Deno.test("a stopping service finishes the job in hand and claims no other", async () => {
  const now = at("2026-12-01T06:00:00Z");
  const jobs = new FakeJobs(now);
  jobs.add("today", "2026-12-02", "schedule");
  jobs.add("today", "2026-12-03", "schedule");
  const writer = fakeWriter();
  let stopping = false;
  const run = writer.run.bind(writer);
  writer.run = (job, tally, today) => {
    // The stop arrives while the first job writes.
    stopping = true;
    return run(job, tally, today);
  };
  assertEquals(await work(jobs, [writer], now, { stopping: () => stopping }), 1);
  assertEquals(writer.ran, ["2026-12-02"]);
  assertEquals(jobs.row("2026-12-02").status, "done");
  assertEquals(jobs.row("2026-12-03").status, "queued");
});

Deno.test("a writer whose bound no longer fits its daily dollars waits, requests too", async () => {
  let now = new Date("2026-12-01T06:00:00Z");
  const jobs = new FakeJobs(() => now);
  jobs.settingsRows.set("today", { enabled: true, ahead: 7, daily_dollars: 1 });
  jobs.add("today", "2026-12-02", "schedule");
  jobs.add("today", "2026-12-03", "schedule");
  jobs.add("today", "2026-12-04", "request");
  const writer = fakeWriter({ "2026-12-04": 0.4, "2026-12-02": 0.4 });
  assertEquals(await work(jobs, [writer], () => now), 2);
  assertEquals(writer.ran, ["2026-12-04", "2026-12-02"]);
  // Each job's ceiling is the bound its claim reserved, never what is left of the day.
  assertEquals(writer.ceilings, [0.5, 0.5]);
  const held = jobs.row("2026-12-03");
  assertEquals(held.status, "queued");
  assertEquals(held.detail, "Waits: $0.80 of $1.00 spent or held today, and a job may cost $0.50.");
  // A request asked for after the cap waits as well.
  jobs.add("today", "2026-12-06", "request");
  assertEquals(await work(jobs, [writer], () => now), 0);
  assertEquals(jobs.row("2026-12-06").status, "queued");
  now = new Date("2026-12-02T00:01:00Z");
  assertEquals(await work(jobs, [writer], () => now), 2);
  assertEquals(writer.ran.slice(2), ["2026-12-06", "2026-12-03"]);
});

Deno.test("a writer turned off runs what an admin asked for alone", async () => {
  const now = at("2026-12-01T06:00:00Z");
  const jobs = new FakeJobs(now);
  jobs.settingsRows.set("today", { enabled: false, ahead: 7, daily_dollars: 3 });
  jobs.add("today", "2026-12-02", "schedule");
  jobs.add("today", "2026-12-03", "request");
  const writer = fakeWriter();
  assertEquals(await work(jobs, [writer], now), 1);
  assertEquals(writer.ran, ["2026-12-03"]);
  assertEquals(jobs.row("2026-12-02").status, "queued");
  // Nor does the schedule queue for it.
  await schedule(jobs, [{ ...writer, missing: () => Promise.resolve(["2026-12-09"]) }], now());
  assertEquals(
    jobs.rows.some((r) => r.target === "2026-12-09"),
    false,
  );
});

Deno.test("a claim holds its bound until the finish settles it, so another cannot spend it", async () => {
  const now = at("2026-12-01T06:00:00Z");
  const jobs = new FakeJobs(now);
  jobs.settingsRows.set("today", { enabled: true, ahead: 7, daily_dollars: 1 });
  jobs.add("today", "2026-12-02", "schedule");
  jobs.add("today", "2026-12-03", "schedule");
  // Another instance's claim, still running, holds 0.6 of the dollar.
  const other = await jobs.claim({ today: 0.6 }, ["today"]);
  assertEquals(other?.target, "2026-12-02");
  assertEquals(await jobs.claim({ today: 0.6 }, ["today"]), null);
  const writer = fakeWriter({}, 0.6);
  assertEquals(await work(jobs, [writer], now), 0);
  assert(jobs.row("2026-12-03").detail.startsWith("Waits: $0.60 of $1.00"));
  // Settled at what it spent, the rest of the dollar is free again.
  assertEquals(await jobs.finish(other?.id ?? "", { status: "done", detail: "", cost: 0.2 }), true);
  assertEquals(await work(jobs, [writer], now), 1);
  assertEquals(jobs.row("2026-12-03").status, "done");
  // A finish that comes after the job was failed as left running keeps its cost, not its outcome.
  const late = jobs.row("2026-12-02");
  late.status = "failed";
  assertEquals(await jobs.finish(late.id, { status: "done", detail: "late", cost: 0.3 }), false);
  assertEquals([late.status, late.cost], ["failed", 0.3]);
});

Deno.test("a job that throws is failed with what it said, its spending kept", async () => {
  const now = at("2026-12-01T06:00:00Z");
  const jobs = new FakeJobs(now);
  jobs.add("today", "fails", "schedule");
  jobs.add("today", "2026-12-02", "schedule");
  assertEquals(await work(jobs, [fakeWriter({ fails: 0.4 })], now), 2);
  assertEquals(jobs.row("fails").status, "failed");
  assertEquals(jobs.row("fails").detail, "Claude answered 500");
  assertEquals(jobs.row("fails").cost, 0.4);
  assertEquals(jobs.row("2026-12-02").status, "done");
});

Deno.test("the schedule queues the window's missing targets once, past live jobs", async () => {
  const now = at("2026-12-01T06:00:00Z");
  const jobs = new FakeJobs(now);
  jobs.add("today", "2026-12-02", "request");
  const writer: Writer = {
    ...fakeWriter(),
    missing: () => Promise.resolve(["2026-12-02", "2026-12-03"]),
  };
  await schedule(jobs, [writer], now());
  await schedule(jobs, [writer], now());
  assertEquals(
    jobs.rows.map((r) => `${r.target} ${r.reason}`),
    ["2026-12-02 request", "2026-12-03 schedule"],
  );
});

// The Today writer.

const BOOK = bookOf({
  rows: [],
  headings: new Map(),
  notes: new Map(),
  titles: new Map(),
  noted: new Set(),
});

function line(plan: Plan, version: string): Line {
  return {
    date: plan.date,
    unit: plan.unit,
    prompt_version: version,
    day: {
      date: plan.date,
      kind: plan.kind,
      theme: "The Opener",
      cover_chapter: 1,
      passage_from: "1:1",
      passage_to: "1:7",
      study: { paragraphs: [], quotes: [] },
      cards: Array.from({ length: 6 }, (_, i) => ({
        front: `What does the opening sura say, part ${i + 1}?`,
        back: "It praises God, Lord of the universe.",
        verses: ["1:2"],
        deeper:
          i === 0
            ? [{ front: "Where else?", back: "Elsewhere in the Quran.", verses: ["6:1"] }]
            : [],
      })),
      verse_id: "1:2",
      heading: "Praise be to God",
      reminder: "",
    },
    dropped: ["deeper card: none"],
  };
}

/** quran_days in memory, and a write that asks no model, keeping what it was given. */
function today(days: DayState[]) {
  const saved: Array<{ date: string; force: boolean; job: string }> = [];
  const asked: Array<{ date: string; note: string; used: Set<string> }> = [];
  const store: TodayStore = {
    days: (from, to) => Promise.resolve(days.filter((d) => d.date >= from && d.date <= to)),
    used: () => Promise.resolve(new Set(["2:255"])),
    prompts: () => Promise.resolve(todayPrompts()),
    book: () => Promise.resolve(BOOK),
    save(l, force, job) {
      saved.push({ date: l.date, force, job });
      const d = days.find((x) => x.date === l.date);
      return Promise.resolve(d?.edited && !force ? "kept" : "written");
    },
  };
  const write = ((_book, plan, o) => {
    asked.push({ date: plan.date, note: o.note ?? "", used: o.used });
    spend(o.tally, 0.2);
    return Promise.resolve({
      line: plan.date === "2026-12-09" ? null : line(plan, o.version ?? ""),
      problem: plan.date === "2026-12-09" ? "the reminder is 12 characters; it is 40 to 180" : null,
      dropped: [],
    });
  }) as typeof writeDay;
  return { writer: todayWriter(store, write), saved, asked };
}

const job = (target: string, reason: Job["reason"], note = ""): Job => ({
  id: `job ${target}`,
  writer: "today",
  target,
  reason,
  note,
});

Deno.test("Today's window: dates from today to ahead without a ready or edited day", async () => {
  const { writer } = today([
    { date: "2026-12-01", ready: true, edited: false },
    { date: "2026-12-03", ready: false, edited: false },
    { date: "2026-12-04", ready: false, edited: true },
  ]);
  assertEquals(await writer.missing(4, "2026-12-01"), ["2026-12-02", "2026-12-03", "2026-12-05"]);
  // The schedule starts with Today's first day.
  assertEquals(await writer.missing(4, "2026-11-20"), ["2026-11-23", "2026-11-24"]);
  assertEquals(await writer.missing(2, "2026-11-20"), []);
});

Deno.test("a request writes over an edited day with its note; the schedule never does", async () => {
  const days = [
    { date: "2026-12-02", ready: true, edited: true },
    { date: "2026-12-03", ready: true, edited: false },
  ];
  const { writer, saved, asked } = today(days);

  const kept = await writer.run(job("2026-12-02", "schedule"), new Tally(3), "2026-12-01");
  assertEquals(kept, { status: "done", detail: "Kept: a person edited the day." });
  const written = await writer.run(job("2026-12-03", "schedule"), new Tally(3), "2026-12-01");
  assertEquals(written.detail, "Already written; nothing asked.");
  assertEquals(asked.length, 0);
  assertEquals(saved.length, 0);

  const t = new Tally(3);
  const asked2 = await writer.run(job("2026-12-02", "request", "Easier cards."), t, "2026-12-01");
  assertEquals(asked2.status, "done");
  assertEquals(
    asked2.detail,
    `Wrote "The Opener" (${planOf("2026-12-02").unit}), 6 cards and 1 deeper.`,
  );
  assertEquals(asked[0]?.note, "Easier cards.");
  assert(asked[0]?.used.has("2:255"));
  assertEquals(saved, [{ date: "2026-12-02", force: true, job: "job 2026-12-02" }]);
  assertEquals(Math.round(t.dollars() * 100), 20);
});

Deno.test("Today's scheduled job writes a missing day, and fails one the checks refuse", async () => {
  const { writer, saved } = today([]);
  const done = await writer.run(job("2026-12-08", "schedule"), new Tally(3), "2026-12-01");
  assertEquals(done.status, "done");
  assertEquals(saved, [{ date: "2026-12-08", force: false, job: "job 2026-12-08" }]);
  const failed = await writer.run(job("2026-12-09", "schedule"), new Tally(3), "2026-12-01");
  assertEquals(failed.status, "failed");
  assert(failed.detail.includes("the reminder is 12 characters"), failed.detail);
  const past = await writer.run(job("2026-11-30", "schedule"), new Tally(3), "2026-12-01");
  assertEquals(past.detail, "Not written: the day has passed.");
  assertEquals(saved.length, 1);
});
