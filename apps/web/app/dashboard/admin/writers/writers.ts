import { addDays } from "../../../../lib/daily/days.ts";

/*
 * The writers: what SubmissionAI writes ahead on its own (`writer_settings`, `writer_jobs`). Each
 * is an entry here, so a second one joins the page by data: its name, what it writes a job at a
 * time, and the prompts that instruct it. The Daily reading's days are the first. Pure, so a test reads it.
 */
export const WRITERS = [
  {
    id: "today",
    title: "Daily reading",
    /** What one job writes, as a heading and a row name it. */
    target: { one: "Day", many: "Days" },
    /** The prompts in SubmissionAI's editor that instruct it: those whose id starts so. */
    prompts: "today-",
  },
] as const;

export type Writer = (typeof WRITERS)[number];
export type WriterId = Writer["id"];

export const writerById = (id: string): Writer | undefined => WRITERS.find((w) => w.id === id);

/** How a writer runs, as `writer_overview` answers it; a writer without a row runs on these. */
export interface WriterSettings {
  enabled: boolean;
  ahead: number;
  dailyDollars: number;
}

export const DEFAULT_SETTINGS: WriterSettings = { enabled: true, ahead: 7, dailyDollars: 3 };

/** What the database holds a writer's settings to (`writer_settings`). */
export const LIMITS = { ahead: 60, dailyDollars: 100, note: 2000 } as const;

export const JOB_STATUSES = ["queued", "running", "done", "failed", "cancelled"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const STATUS_LABELS: Record<JobStatus, string> = {
  queued: "Queued",
  running: "Running",
  done: "Done",
  failed: "Failed",
  cancelled: "Cancelled",
};

/** Queued or running: a job still to finish, which the page waits on. */
export const isLive = (status: JobStatus) => status === "queued" || status === "running";

/** A day's kind as a row and a sheet name it. */
export const KIND_LABELS: Record<string, string> = { passage: "Passage", topic: "Topic" };

export type JobReason = "schedule" | "request";

export const REASON_LABELS: Record<JobReason, string> = {
  schedule: "Scheduled",
  request: "Requested",
};

/** One piece of a writer's work, as the overview lists it. */
export interface WriterJob {
  id: string;
  target: string;
  reason: JobReason;
  note: string;
  status: JobStatus;
  requestedBy: string | null;
  costUsd: number;
  detail: string;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

/** A writer's settings, what it spent today in UTC, and its recent jobs, newest first. */
export interface WriterOverview {
  settings: WriterSettings;
  spentToday: number;
  jobs: WriterJob[];
}

const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const number = (v: unknown, fallback: number) => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : Number.NaN;
  return Number.isFinite(n) ? n : fallback;
};
const string = (v: unknown) => (typeof v === "string" ? v : "");
const moment = (v: unknown) => (typeof v === "string" && v ? v : null);

/** `writer_overview`'s answer read, the defaults standing in for anything missing. */
export function overviewOf(value: unknown): WriterOverview {
  const o = record(value);
  const s = record(o.settings);
  const jobs = Array.isArray(o.jobs) ? o.jobs : [];
  return {
    settings: {
      enabled: typeof s.enabled === "boolean" ? s.enabled : DEFAULT_SETTINGS.enabled,
      ahead: number(s.ahead, DEFAULT_SETTINGS.ahead),
      dailyDollars: number(s.daily_dollars, DEFAULT_SETTINGS.dailyDollars),
    },
    spentToday: number(o.spent_today, 0),
    jobs: jobs.flatMap((j) => {
      const r = record(j);
      const status = string(r.status) as JobStatus;
      if (!string(r.id) || !JOB_STATUSES.includes(status)) return [];
      return [
        {
          id: string(r.id),
          target: string(r.target),
          reason: r.reason === "request" ? "request" : "schedule",
          note: string(r.note),
          status,
          requestedBy: moment(r.requested_by),
          costUsd: number(r.cost_usd, 0),
          detail: string(r.detail),
          createdAt: string(r.created_at),
          startedAt: moment(r.started_at),
          finishedAt: moment(r.finished_at),
        },
      ];
    }),
  };
}

/** Each target's live job, queued or running; the newest where there were ever two. */
export function liveJobs(jobs: readonly WriterJob[]): Map<string, WriterJob> {
  const live = new Map<string, WriterJob>();
  for (const j of jobs) if (isLive(j.status) && !live.has(j.target)) live.set(j.target, j);
  return live;
}

/** Dollars as a bill writes them, to the cent, and to the hundredth of a cent where a job cost less. */
export const usd = (dollars: number) =>
  dollars.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });

/** "Mon, Nov 24": a day of the window as its row names it, in UTC as the days are kept. */
export const dayName = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

/** The Daily reading's days from yesterday to the window's end, `ahead` days past today, by UTC. */
export const windowDays = (today: string, ahead: number) =>
  Array.from({ length: Math.max(0, ahead) + 2 }, (_, i) => addDays(today, i - 1));

export type Standing = "past" | "open" | "ahead";

/**
 * Where a day stands for writing it again: `past` before yesterday in UTC, `open` while some
 * calendar is on it (yesterday to tomorrow, since the earliest and latest time zones are a day
 * apart from UTC), else `ahead`. The regenerate dialog says the first two.
 */
export function dayStanding(day: string, today: string): Standing {
  if (day > addDays(today, 1)) return "ahead";
  return day < addDays(today, -1) ? "past" : "open";
}

/** A settings value as typed: a whole number of days, 0 to 60, or null. */
export function aheadOf(typed: string): number | null {
  const t = typed.trim();
  if (!/^\d{1,2}$/.test(t)) return null;
  const n = Number(t);
  return n <= LIMITS.ahead ? n : null;
}

/** A daily cap as typed, "$3" or "2.50": dollars to the cent, 0 to 100, or null. */
export function dollarsOf(typed: string): number | null {
  const t = typed.trim().replace(/^\$/, "");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n <= LIMITS.dailyDollars ? n : null;
}

/** What the dialog says before a day is written again, from where the day stands. */
export function regenerateNote({
  standing,
  edited,
  status,
}: {
  standing: Standing;
  edited: boolean;
  status: JobStatus | null;
}): string {
  return [
    standing === "past"
      ? "This day is past. Writing it again changes it for anyone who reads it later."
      : standing === "open"
        ? "This day is open on some calendars and may already be read. Writing it again changes it at once."
        : "",
    edited ? "A person edited this day. Writing it again replaces their edits." : "",
    status === "queued" ? "It is queued already, so this replaces its note." : "",
  ]
    .filter(Boolean)
    .join(" ");
}
