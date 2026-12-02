/** What the dashboard reads of an index run to say how it ended. */
interface RunEnd {
  ok: boolean;
  /** Null while the run is going. */
  finished_at?: string | null;
  /** Every failure the run met, one line each: documents, and sources it could not finish. */
  detail: unknown;
  /** How many of those failures were single documents. */
  documents_failed: number;
}

/**
 * Whether a run stopped short: it threw, the host stopped it, or a source failed or was not
 * reached. A run whose only failures were documents finished; those documents are counted once,
 * by the documents status, and each keeps its error until a later run indexes it.
 */
export function stopped(run: RunEnd): boolean {
  if (run.ok || running(run)) return false;
  const failures = Array.isArray(run.detail) ? run.detail.length : 0;
  return failures === 0 || failures > run.documents_failed;
}

/** A run recorded as begun and not yet as ended. */
export const running = (run: Pick<RunEnd, "finished_at">) => run.finished_at === null;

/** cron-index runs at half past every hour; three hours without a run is two missed in a row. */
export const INDEX_STALE_MS = 3 * 60 * 60 * 1000;

/** Whether the indexer has gone quiet: its last run finished longer ago than it may miss. */
export const quiet = (finishedAt: string, now = Date.now()) =>
  now - new Date(finishedAt).getTime() > INDEX_STALE_MS;
