// The writers: what SubmissionAI writes on a schedule, run by the ai service beside its answers
// (docs/Features/writers.md). Each writer keeps a window of targets written (for Today, the days
// from today to `ahead` days on) and spends at most its daily dollars, by UTC day; both are set on
// the dashboard (writer_settings, the defaults without a row). Every piece of work is a job in
// writer_jobs: the schedule queues the window's missing targets each hour, an admin queues one
// by hand with a note, and the service claims queued jobs a minute at a time and runs them one by
// one. Several instances may run: a claim is atomic, a target holds one live job, and a job left
// running by an instance that stopped is failed by a later claim and queued again by the schedule.
// The daily dollars hold across them: a claim reserves the most its job may cost (the writer's
// `bound`) beside what the writer has spent or holds that day, in the same transaction, and the
// finish settles the reservation with what was spent.

import type { Db } from "../../_shared/db.ts";
import { warn } from "../../_shared/log.ts";
import { Tally } from "../write/common.ts";

/** How a writer runs, as writer_settings keeps it. */
export interface WriterSettings {
  enabled: boolean;
  ahead: number;
  daily_dollars: number;
}

/** A writer without a row runs on these, as writer_overview shows them. */
export const DEFAULT_SETTINGS: WriterSettings = {
  enabled: true,
  ahead: 7,
  daily_dollars: 3,
};

export interface Job {
  id: string;
  writer: string;
  target: string;
  reason: "schedule" | "request";
  note: string;
}

/** What came of a job, kept on its row. */
export interface Outcome {
  status: "done" | "failed";
  detail: string;
}

/** One writer: the targets of its window not yet written, and how it runs a job. */
export interface Writer {
  name: string;
  /** The most one job may cost, in dollars: what a claim reserves, and the job's own ceiling. */
  bound: number;
  /** The targets from `today` (a UTC date) to `ahead` on that are not written. */
  missing(ahead: number, today: string): Promise<string[]>;
  /** Runs a job, its spending counted on `tally`, whose ceiling is the writer's `bound`. */
  run(job: Job, tally: Tally, today: string): Promise<Outcome>;
}

/** What the runner reads and writes of writer_settings and writer_jobs. */
export interface Jobs {
  settings(): Promise<Map<string, WriterSettings>>;
  /** Dollars a writer's jobs begun since the start of `today` (UTC) have spent or still hold. */
  spentToday(writer: string, today: string): Promise<number>;
  /** Queues targets for the schedule, past those with a live job; answers how many. */
  queue(writer: string, targets: string[]): Promise<number>;
  /**
   * The oldest job it may run, requests first, of a writer in `bounds` whose bound still fits its
   * daily dollars, reserving it; a scheduled one only of a writer in `scheduled`.
   */
  claim(bounds: Record<string, number>, scheduled: string[]): Promise<Job | null>;
  /** Settles a job with what it spent; false when it was no longer running. */
  finish(id: string, outcome: Outcome & { cost: number }): Promise<boolean>;
  /** Says on a writer's queued jobs why they wait. */
  hold(writer: string, detail: string): Promise<void>;
}

/** The longest detail writer_jobs keeps. */
const MAX_DETAIL = 8000;

/** The UTC date of a moment. */
export const utcDate = (at: Date) => at.toISOString().slice(0, 10);

const dollars = (n: number) => `$${n.toFixed(2)}`;

/** A log line as the service's others are: its `message`, `level` and `event`. */
const say = (message: string, more: Record<string, unknown> = {}) =>
  console.log(JSON.stringify({ message, level: "info", event: "ai writers", ...more }));

/** writer_settings and writer_jobs through the service role. */
export function jobsIn(db: Db): Jobs {
  return {
    async settings() {
      const { data, error } = await db
        .from("writer_settings")
        .select("writer, enabled, ahead, daily_dollars");
      if (error) throw new Error(`writer settings: ${error.message}`);
      return new Map(
        (data ?? []).map((r) => [
          r.writer,
          {
            enabled: r.enabled,
            ahead: r.ahead,
            daily_dollars: Number(r.daily_dollars),
          },
        ]),
      );
    },
    async spentToday(writer, today) {
      const { data, error } = await db
        .from("writer_jobs")
        .select("cost_usd, reserved_usd")
        .eq("writer", writer)
        .gte("started_at", `${today}T00:00:00Z`);
      if (error) throw new Error(`writer spending: ${error.message}`);
      return (data ?? []).reduce((sum, r) => sum + Number(r.cost_usd) + Number(r.reserved_usd), 0);
    },
    async queue(writer, targets) {
      if (!targets.length) return 0;
      const { data, error } = await db.rpc("queue_writer_jobs", {
        p_writer: writer,
        p_targets: targets,
      });
      if (error) throw new Error(`queueing ${writer}: ${error.message}`);
      return data ?? 0;
    },
    async claim(bounds, scheduled) {
      const { data, error } = await db.rpc("claim_writer_job", {
        p_bounds: bounds,
        p_scheduled: scheduled,
      });
      if (error) throw new Error(`claiming a job: ${error.message}`);
      const job = data as { id: string | null } | null;
      if (!job?.id) return null;
      const row = data as unknown as Job;
      return {
        id: row.id,
        writer: row.writer,
        target: row.target,
        reason: row.reason,
        note: row.note ?? "",
      };
    },
    async finish(id, { status, detail, cost }) {
      const { data, error } = await db.rpc("finish_writer_job", {
        p_id: id,
        p_status: status,
        p_detail: detail.slice(0, MAX_DETAIL),
        p_cost: Math.round(cost * 10_000) / 10_000,
      });
      if (error) throw new Error(`finishing job ${id}: ${error.message}`);
      return data === true;
    },
    async hold(writer, detail) {
      const { error } = await db
        .from("writer_jobs")
        .update({ detail })
        .eq("writer", writer)
        .eq("status", "queued")
        .neq("detail", detail);
      if (error) throw new Error(`holding ${writer}: ${error.message}`);
    },
  };
}

/** Queues each enabled writer's missing targets; a writer that fails is logged and the rest go on. */
export async function schedule(jobs: Jobs, writers: Writer[], now: Date): Promise<void> {
  const settings = await jobs.settings();
  const today = utcDate(now);
  for (const writer of writers) {
    const s = settings.get(writer.name) ?? DEFAULT_SETTINGS;
    if (!s.enabled) continue;
    try {
      const missing = await writer.missing(s.ahead, today);
      const queued = await jobs.queue(writer.name, missing);
      if (queued) {
        say(`ai writers: ${writer.name} queued ${queued}`, {
          writer: writer.name,
          queued,
        });
      }
    } catch (error) {
      warn(`ai writers: ${writer.name} schedule`, error);
    }
  }
}

/**
 * Runs queued jobs one at a time until none is left that may run now, and answers how many ran.
 * Before each, a writer whose bound no longer fits its daily dollars beside what it has spent or
 * holds takes no job, scheduled or asked for, and says so on its queued jobs; the claim checks the
 * same in the database, where another instance's jobs count too. A writer turned off runs only
 * what an admin asked for. A job that throws is failed with what it said; what it spent is kept
 * either way.
 */
export async function work(
  jobs: Jobs,
  writers: Writer[],
  now: () => Date = () => new Date(),
  {
    limit = 20,
    stopping = () => false,
  }: {
    limit?: number;
    /** True once the service is stopping: the job in hand finishes, and none is claimed after it. */
    stopping?: () => boolean;
  } = {},
): Promise<number> {
  let ran = 0;
  while (ran < limit && !stopping()) {
    const today = utcDate(now());
    const settings = await jobs.settings();
    const bounds: Record<string, number> = {};
    const scheduled: string[] = [];
    for (const writer of writers) {
      const s = settings.get(writer.name) ?? DEFAULT_SETTINGS;
      const spent = await jobs.spentToday(writer.name, today);
      if (spent + writer.bound > s.daily_dollars) {
        await jobs.hold(
          writer.name,
          `Waits: ${dollars(spent)} of ${dollars(
            s.daily_dollars,
          )} spent or held today, and a job may cost ${dollars(writer.bound)}.`,
        );
        continue;
      }
      bounds[writer.name] = writer.bound;
      if (s.enabled) scheduled.push(writer.name);
    }
    if (!Object.keys(bounds).length) return ran;
    const job = await jobs.claim(bounds, scheduled);
    if (!job) return ran;
    const writer = writers.find((w) => w.name === job.writer) as Writer;
    const tally = new Tally(writer.bound);
    let outcome: Outcome;
    try {
      outcome = await writer.run(job, tally, today);
    } catch (error) {
      outcome = {
        status: "failed",
        detail: error instanceof Error ? error.message : String(error),
      };
    }
    const cost = tally.dollars();
    const settled = await jobs.finish(job.id, { ...outcome, cost });
    ran++;
    const line = `ai writers: ${job.writer} ${job.target} ${outcome.status}, ${dollars(cost)}`;
    // A job that ran past the stale limit was failed by another claim; its cost is kept, its outcome not.
    if (!settled) {
      warn(`${line}, after it was failed as left running`, outcome.detail);
    } else if (outcome.status === "failed") warn(line, outcome.detail);
    else say(line, { writer: job.writer, target: job.target, cost });
  }
  return ran;
}

/**
 * Runs the writers in the background: every minute the queued jobs, and every hour the schedule
 * first. A step that fails is logged and the next goes on; the schedule is tried again each minute
 * until it succeeds. Answers a stop, which claims nothing more and resolves once the job in hand,
 * if any, has finished and settled what it spent, so a deploy lets it end rather than leave it
 * running for a later claim to fail.
 */
export function startWriters(
  jobs: Jobs,
  writers: Writer[],
  {
    every = 60_000,
    scheduleEvery = 3_600_000,
  }: {
    every?: number;
    scheduleEvery?: number;
  } = {},
): () => Promise<void> {
  let scheduledAt = 0;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> = Promise.resolve();
  const step = async () => {
    if (!stopped && Date.now() - scheduledAt >= scheduleEvery) {
      try {
        await schedule(jobs, writers, new Date());
        scheduledAt = Date.now();
      } catch (error) {
        warn("ai writers: schedule", error);
      }
    }
    try {
      await work(jobs, writers, undefined, { stopping: () => stopped });
    } catch (error) {
      warn("ai writers: work", error);
    }
    if (stopped) return;
    timer = setTimeout(() => {
      running = step();
    }, every);
    // The server keeps the process alive; the writers never keep a stopping one.
    Deno.unrefTimer(timer);
  };
  timer = setTimeout(
    () => {
      running = step();
    },
    Math.min(every, 10_000),
  );
  Deno.unrefTimer(timer);
  say("ai writers: started", { writers: writers.map((w) => w.name) });
  return () => {
    stopped = true;
    clearTimeout(timer);
    return running;
  };
}
