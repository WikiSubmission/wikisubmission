import { createWsClient, type WsClient } from "@ws/db";
import { CHAPTER_COUNT } from "@ws/quran";
import { serverSupabaseEnv } from "./auth/env";
import { type JobFacts, type JobsAnswer, judgeJobs, standIn } from "./jobs";

/** Long enough for a healthy database, short enough to answer before a monitor gives up. */
const DEADLINE_MS = 3000;

let client: WsClient | null = null;

/**
 * Counts the suras in the database, past the day-long data cache the pages read through, so the
 * answer is for the database as it is now rather than for a copy kept from before an outage. The
 * cause of a failure goes to the server's log; the caller learns only that the probe failed.
 */
export async function probeQuran(): Promise<Response> {
  const headers = { "cache-control": "no-store" };
  try {
    client ??= createWsClient(serverSupabaseEnv());
    const { count, error } = await client
      .from("quran_chapters")
      .select("chapter_number", { count: "exact", head: true })
      .abortSignal(AbortSignal.timeout(DEADLINE_MS));
    if (error) throw new Error(error.message);
    if (count !== CHAPTER_COUNT) throw new Error(`${count} suras came back`);
    return Response.json({ ok: true, probe: "quran" }, { headers });
  } catch (error) {
    console.error(
      `health: the quran probe failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    return Response.json({ ok: false, probe: "quran" }, { status: 503, headers });
  }
}

/** How long one answer on the scheduled work stands: a monitor asks every few minutes. */
const JOBS_KEPT_MS = 30_000;
let jobs: JobsAnswer | null = null;
/** The last answer the database gave, which a failed read may stand on (`standIn`). */
let lastRead: JobsAnswer | null = null;

/**
 * Whether the scheduled work keeps up (lib/jobs.ts), for an outside monitor: 200 when it does,
 * 503 naming what is wrong. Read through `job_health()`, which answers anon with times and
 * verdicts and nothing private, and kept 30 seconds so asking often costs the database nothing.
 * A read that fails stands on the last one for a while (`standIn`), so a deploy is not an outage.
 */
export async function probeJobs(): Promise<Response> {
  const headers = { "cache-control": "no-store" };
  const now = Date.now();
  if (!jobs || now - jobs.at > JOBS_KEPT_MS) {
    try {
      client ??= createWsClient(serverSupabaseEnv());
      const { data, error } = await client
        .rpc("job_health")
        .abortSignal(AbortSignal.timeout(DEADLINE_MS));
      if (error) throw new Error(error.message);
      const verdict = judgeJobs(data as unknown as JobFacts);
      // A failed run is told, 200; only a job silent, stale or failing past its grace, notify
      // holding what is due, or today's Daily reading not ready, is 503, so a night's failed
      // shelves or a gap later in the week do not read as an outage to a monitor.
      jobs = { at: now, body: verdict, status: verdict.down ? 503 : 200 };
      lastRead = jobs;
    } catch (error) {
      console.error(
        `health: the jobs probe failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      jobs = standIn(lastRead, now);
    }
  }
  return Response.json(jobs.body, { status: jobs.status, headers });
}
