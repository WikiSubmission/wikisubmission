// Admission of an indexer run: one at a time. A run begins by inserting its row in ai_runs, which
// admits one row with no finish time (the unique index ai_runs_one_open), so of two runs that
// start at once, the hourly schedule's and one started by hand, the second's insert fails and it
// leaves. An open run older than the stale deadline was killed without a word and is marked so
// before this one begins. Any other failure to read, close or insert refuses the run: work whose
// ownership is uncertain is not done, and the refusal is the record.

import type { Db } from "../../_shared/db.ts";

export interface Admission {
  startedAt: string;
  sources: string[];
  /** How old an open run must be to count as killed without a word. */
  staleMs: number;
  now?: () => number;
}

export type Admitted =
  | { admitted: true; id: string }
  | { admitted: false; reason: "another run" | "refused"; message: string };

export async function beginRun(db: Db, a: Admission): Promise<Admitted> {
  const now = a.now ?? Date.now;
  const { data: open, error } = await db
    .from("ai_runs")
    .select("id,started_at")
    .is("finished_at", null)
    .order("started_at", { ascending: false })
    .limit(5);
  if (error) {
    return {
      admitted: false,
      reason: "refused",
      message: `the open runs could not be read: ${error.message}`,
    };
  }
  for (const r of open ?? []) {
    if (now() - new Date(r.started_at).getTime() < a.staleMs) {
      return {
        admitted: false,
        reason: "another run",
        message: `a run that began ${r.started_at} is still going`,
      };
    }
    const closed = await db
      .from("ai_runs")
      .update({
        ok: false,
        finished_at: new Date(now()).toISOString(),
        error: "interrupted: the run ended without a record",
      })
      .eq("id", r.id)
      .is("finished_at", null);
    if (closed.error) {
      return {
        admitted: false,
        reason: "refused",
        message: `a stale run could not be closed: ${closed.error.message}`,
      };
    }
  }
  const { data, error: insertError } = await db
    .from("ai_runs")
    .insert({ started_at: a.startedAt, ok: false, sources: a.sources })
    .select("id")
    .single();
  if (insertError) {
    if (insertError.code === "23505") {
      return { admitted: false, reason: "another run", message: "another run began first" };
    }
    return {
      admitted: false,
      reason: "refused",
      message: `the run could not be recorded: ${insertError.message}`,
    };
  }
  return { admitted: true, id: data.id };
}
