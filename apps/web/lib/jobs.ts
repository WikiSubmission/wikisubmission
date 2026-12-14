/**
 * Whether the scheduled work is keeping up, from what `job_health()` returns: the notify worker
 * checks in every minute and sends every few seconds, the AI library index runs hourly at :30,
 * the Quran's suggestions daily at 03:00 UTC, and the database's dump daily at 05:00 UTC. Each
 * window allows one late or missed turn. The days of the Daily reading are written by the ai service's
 * writer, a week ahead by default, so what is watched of them is the first day from today that is
 * not ready: today's is an outage, one in the next few days a warning.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/**
 * Notify checks in each minute; ten without one is a stopped worker. Five was shorter than a deploy
 * of the stack, which restarts notify with the rest, so each such deploy read as notify stopping.
 */
const NOTIFY_SILENT_MS = 10 * MINUTE;
/** Failed passes in a row, the newest this recent, that mean notify is failing, not hiccupping. */
const NOTIFY_FAILED_PASSES = 3;
const NOTIFY_FAILED_RECENT_MS = 15 * MINUTE;
/**
 * How long a delivery may wait past its due time before notify is behind, and before it is an
 * outage: the worker sends each second, so two minutes is a backlog, and a prayer's notification
 * is no use after ten, when it is marked missed.
 */
const NOTIFY_BEHIND_MS = 2 * MINUTE;
const NOTIFY_BACKLOG_MS = 10 * MINUTE;
/** Deliveries gone unsent in one UTC day that are more than a push service's hiccup. */
const NOTIFY_MISSED_TODAY = 10;
/**
 * The planner runs each minute and writes the next hours down. Fifteen minutes without a plan that
 * succeeded is degraded; an hour is an outage, since what is due next was never planned.
 */
const NOTIFY_PLAN_STALE_MS = 15 * MINUTE;
const NOTIFY_PLAN_DOWN_MS = HOUR;
/** The sending loop runs each second: failing this long is more than one service's hiccup. */
const NOTIFY_DELIVER_FAILING_MS = 5 * MINUTE;
/** Hourly at :30, a run taking up to 50 minutes: three hours is one missed run and then some. */
export const INDEX_STALE_MS = 3 * HOUR;
/** Runs that finish and fail: this long without one that succeeded is an outage, five in a row. */
const INDEX_FAILING_MS = 6 * HOUR;
/** Daily at 03:00 UTC, with two hours' grace. */
const SUGGEST_STALE_MS = 26 * HOUR;
/** A night that fails is degraded; a second is an outage, the shelves a day and more stale. */
const SUGGEST_FAILING_MS = 36 * HOUR;
/** Daily at 05:00 UTC, with two hours' grace. */
const DUMP_STALE_MS = 26 * HOUR;
/** Less than a database with its content could dump to: a dump this small is not one. */
const DUMP_LEAST_BYTES = 1_000_000;
/** The copy to R2, daily at 05:30 UTC, with two hours' grace. */
const OFFSITE_STALE_MS = 26 * HOUR;
/**
 * The days after the earliest reader's today of the Daily reading that should be ready. The writer
 * keeps a week ahead; a gap this near means it has stopped or keeps failing, and it is an outage
 * while there are still days to fill it.
 */
export const DAYS_AHEAD = 3;
/**
 * How far ahead of UTC the earliest reader's day is: at UTC+14 a reader opens tomorrow's (UTC)
 * reading ten hours before midnight UTC.
 */
const EARLIEST_ZONE_MS = 14 * HOUR;

/** A day of the Daily reading as `job_health()` sees it: ready with its study and its cards. */
export type DayState = "ready" | "missing" | "no_study" | "few_cards";

const DAY_STATE_WORDS: Record<Exclude<DayState, "ready">, string> = {
  missing: "not written",
  no_study: "written without its study",
  few_cards: "written without its cards",
};

/** One of the notify worker's loops, as `job_health` reports it: its times, not its errors. */
export interface NotifyLoop {
  started_at: string | null;
  succeeded_at: string | null;
  failed_at: string | null;
}

export interface JobFacts {
  now: string;
  notify: {
    seen_at: string | null;
    failed_in_a_row: number;
    last_failed_at: string | null;
    /** Since when the oldest delivery that is due has waited to be sent; null with none waiting. */
    oldest_overdue_at: string | null;
    /** Deliveries marked missed whose time fell in today, UTC. */
    missed_today: number;
    /**
     * The worker is logging rather than sending: alive, but nothing reaches a phone. Absent from a
     * database before the field.
     */
    dry_run?: boolean | null;
    /** What the worker can send to (apns, fcm, web, email). */
    senders?: string[] | null;
    /**
     * Each loop's last start, success and failure, as the worker last reported them; absent from
     * a worker before it reported them.
     */
    loops?: Record<string, NotifyLoop> | null;
  };
  /** `succeeded_at` is the last run that succeeded, or failed on single documents alone. */
  index: {
    finished_at: string;
    ok: boolean;
    documents_only: boolean;
    succeeded_at: string | null;
  } | null;
  suggest: { finished_at: string; ok: boolean; succeeded_at: string | null } | null;
  dump: { finished_at: string; bytes: number } | null;
  /** The newest dump the copy to R2 found there at its size. */
  offsite: { copied_at: string | null };
  /**
   * Today (UTC), the first date from today on which the Daily reading is not ready, the state of
   * today and the six days after it, and the last ready day.
   */
  days: {
    today: string;
    first_unready: string;
    /** `edited`: a person edited the day, so the writer's schedule leaves it to an admin. */
    week: Array<{ date: string; state: DayState; edited?: boolean }>;
    last_ready: string | null;
  };
}

export type JobName = "notify" | "index" | "suggest" | "dump" | "offsite" | "days";

export interface JobVerdict {
  /** Every job fresh and its last run good. */
  ok: boolean;
  /**
   * A job silent or stale past its grace, never recorded, failing run after run past its grace,
   * or notify holding deliveries past their use: an outage of the scheduled work, which an
   * outside monitor should call down. A last run that failed with the job still on time, or
   * notify a little behind, is degraded instead: named in `problems`, answered 200.
   */
  down: boolean;
  /** Each job's latest sign of life, as the database recorded it. */
  jobs: Record<JobName, { ok: boolean; at: string | null }>;
  /** What is wrong, one sentence a job; empty when all is well. */
  problems: string[];
}

/** A date (YYYY-MM-DD) `n` days on. */
const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * 24 * HOUR).toISOString().slice(0, 10);

const ago = (ms: number) => {
  const minutes = Math.round(ms / MINUTE);
  if (minutes < 120) return `${minutes} minutes`;
  return `${Math.round(ms / HOUR)} hours`;
};

/** The verdict on each job, judged against the database's own clock. */
export function judgeJobs(facts: JobFacts): JobVerdict {
  const now = Date.parse(facts.now);
  const age = (at: string | null | undefined) => (at ? now - Date.parse(at) : null);
  const problems: Partial<Record<JobName, string>> = {};
  /** The jobs whose problem is an outage rather than a failed run. */
  const outages = new Set<JobName>();
  const outage = (job: JobName, why: string) => {
    problems[job] = why;
    outages.add(job);
  };

  const seen = age(facts.notify.seen_at);
  const lastFailed = age(facts.notify.last_failed_at);
  if (seen === null) outage("notify", "notify has never checked in");
  else if (facts.notify.dry_run) outage("notify", "notify is logging, not sending");
  else if (seen > NOTIFY_SILENT_MS) outage("notify", `notify has not checked in for ${ago(seen)}`);
  else if (
    facts.notify.failed_in_a_row >= NOTIFY_FAILED_PASSES &&
    lastFailed !== null &&
    lastFailed <= NOTIFY_FAILED_RECENT_MS
  )
    problems.notify = `notify's last ${facts.notify.failed_in_a_row} passes failed`;
  // A worker that checks in and still falls behind: what is due waits, or went unsent.
  const waiting =
    seen !== null && seen <= NOTIFY_SILENT_MS ? age(facts.notify.oldest_overdue_at) : null;
  if (waiting !== null && waiting > NOTIFY_BACKLOG_MS)
    outage("notify", `notify has held a due notification for ${ago(waiting)}`);
  else if (!problems.notify && waiting !== null && waiting > NOTIFY_BEHIND_MS)
    problems.notify = `notify is ${ago(waiting)} behind on what is due`;
  else if (!problems.notify && facts.notify.missed_today >= NOTIFY_MISSED_TODAY)
    problems.notify = `notify missed ${facts.notify.missed_today} notifications today`;
  // Each loop on its own, while the worker checks in: one that works must not hide one that fails.
  const loops = facts.notify.loops ?? {};
  if (seen !== null && seen <= NOTIFY_SILENT_MS && !outages.has("notify")) {
    const failing = (loop?: NotifyLoop) => {
      const failed = loop?.failed_at;
      return Boolean(failed) && (!loop?.succeeded_at || (failed ?? "") > loop.succeeded_at);
    };
    // Since the last plan that succeeded, or since planning began where none has yet.
    const plan = loops.plan;
    const unplanned = plan ? age(plan.succeeded_at ?? plan.started_at) : null;
    if (unplanned !== null && plan && (failing(plan) || !plan.succeeded_at)) {
      const why = `notify has not planned in ${ago(unplanned)}`;
      if (unplanned > NOTIFY_PLAN_DOWN_MS) outage("notify", why);
      else if (!problems.notify && unplanned > NOTIFY_PLAN_STALE_MS) problems.notify = why;
    }
    const deliver = loops.deliver;
    const unsent =
      deliver && failing(deliver) ? age(deliver.succeeded_at ?? deliver.started_at) : null;
    if (!problems.notify && unsent !== null && unsent > NOTIFY_DELIVER_FAILING_MS)
      problems.notify = `notify's sending has failed for ${ago(unsent)}`;
    if (!problems.notify && failing(loops.mail)) problems.notify = "notify's email failed";
  }

  const index = facts.index;
  const indexAge = age(index?.finished_at);
  if (!index || indexAge === null) outage("index", "the AI index has never finished a run");
  else if (indexAge > INDEX_STALE_MS)
    outage("index", `the AI index has not finished a run in ${ago(indexAge)}`);
  // A document that fails alone is the dashboard's to show; a source or the run failing is not,
  // and run after run of it is an outage though each finished on time.
  else if (!index.ok && !index.documents_only) {
    const good = age(index.succeeded_at);
    if (good === null) outage("index", "the AI index has never had a run succeed");
    else if (good > INDEX_FAILING_MS)
      outage("index", `the AI index has not had a run succeed in ${ago(good)}`);
    else problems.index = "the AI index's last run failed";
  }

  const suggest = facts.suggest;
  const suggestAge = age(suggest?.finished_at);
  if (!suggest || suggestAge === null) outage("suggest", "the suggestions have never run");
  else if (suggestAge > SUGGEST_STALE_MS)
    outage("suggest", `the suggestions have not run in ${ago(suggestAge)}`);
  else if (!suggest.ok) {
    const good = age(suggest.succeeded_at);
    if (good === null) outage("suggest", "the suggestions have never had a run succeed");
    else if (good > SUGGEST_FAILING_MS)
      outage("suggest", `the suggestions have not had a run succeed in ${ago(good)}`);
    else problems.suggest = "the suggestions' last run failed";
  }

  const dump = facts.dump;
  const dumpAge = age(dump?.finished_at);
  if (!dump || dumpAge === null) outage("dump", "the nightly dump has never been recorded");
  else if (dumpAge > DUMP_STALE_MS)
    outage("dump", `the nightly dump has not finished in ${ago(dumpAge)}`);
  else if (dump.bytes < DUMP_LEAST_BYTES)
    outage("dump", `the last dump is only ${dump.bytes} bytes`);

  // Its own job: dumps that go on while the copy has stopped leave the server's three days alone.
  const copiedAt = facts.offsite?.copied_at ?? null;
  const offsiteAge = age(copiedAt);
  if (offsiteAge === null) outage("offsite", "the copy to R2 has never been recorded");
  else if (offsiteAge > OFFSITE_STALE_MS)
    outage("offsite", `the copy to R2 has not been made in ${ago(offsiteAge)}`);

  // A gap in the days a reader opens soon is an outage while there is time to fill it: the writer
  // runs hourly, so one this near means it has stopped, keeps failing, or was told to leave the
  // day. The days are counted from the earliest reader's today, which is UTC's tomorrow for the
  // last ten hours of a UTC day. An edited day is the writer's never, so it says so.
  const days = facts.days;
  const earliest = new Date(Date.parse(facts.now) + EARLIEST_ZONE_MS).toISOString().slice(0, 10);
  const gap = days.week.find((d) => d.date === days.first_unready);
  const unready = gap?.state ?? "missing";
  const said = `${DAY_STATE_WORDS[unready === "ready" ? "missing" : unready]}${
    gap?.edited ? ", and a person edited it, so the writer leaves it to an admin" : ""
  }`;
  if (days.first_unready === days.today)
    outage("days", `today's Daily reading (${days.today}) is ${said}`);
  else if (days.first_unready <= addDays(earliest, DAYS_AHEAD))
    outage("days", `the Daily reading for ${days.first_unready} is ${said}`);

  const list = Object.values(problems);
  return {
    ok: list.length === 0,
    down: outages.size > 0,
    jobs: {
      notify: { ok: !problems.notify, at: facts.notify.seen_at },
      index: { ok: !problems.index, at: index?.finished_at ?? null },
      suggest: { ok: !problems.suggest, at: suggest?.finished_at ?? null },
      dump: { ok: !problems.dump, at: dump?.finished_at ?? null },
      offsite: { ok: !problems.offsite, at: copiedAt },
      days: { ok: !problems.days, at: days.last_ready },
    },
    problems: list,
  };
}

/** One answer of `/health/jobs`, as it is kept between asks. */
export interface JobsAnswer {
  at: number;
  body: object;
  status: number;
}

/**
 * How long the last answer read stands in for one the database cannot give: a deploy of the stack
 * recreates the gateway for a minute or two, and the jobs did not stop for it. A database still
 * silent after this is a 503 of its own.
 */
export const JOBS_STAND_IN_MS = 10 * MINUTE;

/** What a failed read answers: the last one read, while it is recent, else that it failed. */
export function standIn(last: JobsAnswer | null, now: number): JobsAnswer {
  if (last && now - last.at <= JOBS_STAND_IN_MS) return { ...last, at: now };
  return { at: now, body: { ok: false, problems: ["the database did not answer"] }, status: 503 };
}
