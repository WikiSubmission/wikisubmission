// Runs the suggestion once and exits: the shape a scheduled task expects. It fills the shelves.
// Success prints one JSON line with the count; any failure prints its reason and exits non-zero,
// so the host's log and exit code say what happened. Either way the run is recorded in
// quran_suggestion_runs, where the dashboard reads it, with what it was made with (the model and
// the brief's version). The day's words are content now, written ahead by `pnpm db ai:write
// today`, not here. The site reads the shelves per request, so a publish needs no cache refresh.
import { connect } from "../_shared/db.ts";
import { env } from "../_shared/env.ts";
import { SuggestError } from "./errors.ts";
import { BATCH_SIZE, MODEL, PROMPT_VERSION } from "./shelves.ts";
import { suggest } from "./suggest.ts";
import type { SuggestDeps } from "./types.ts";

interface RunRow {
  started_at: string;
  ok: boolean;
  written: number;
  error: string | null;
  detail: string[];
  model: string;
  prompt_version: string;
}

/** Best effort: a run that cannot be recorded still counts by its exit code. */
async function record(row: RunRow, fetcher: typeof fetch) {
  try {
    const url = env("SUPABASE_URL", "optional");
    const key = env("SUPABASE_SERVICE_ROLE_KEY", "optional");
    if (!url || !key) return;
    const db = connect(url, key, fetcher);
    const { error } = await db.from("quran_suggestion_runs").insert(row);
    if (error) console.warn(`suggest: the run was not recorded: ${error.message}`);
  } catch (error) {
    console.warn(`suggest: the run was not recorded: ${String(error)}`);
  }
}

/** One run, recorded. Resolves with the exit code: 0 when the shelves were whole. */
export async function runOnce(deps: SuggestDeps = {}): Promise<number> {
  const startedAt = new Date().toISOString();
  const fetcher = deps.fetch ?? globalThis.fetch;
  const shelves = await runShelves(deps);
  await record(
    {
      started_at: startedAt,
      ok: shelves.ok,
      written: shelves.written,
      error: shelves.error,
      detail: shelves.detail,
      model: MODEL,
      prompt_version: PROMPT_VERSION,
    },
    fetcher,
  );
  return shelves.ok ? 0 : 1;
}

interface Outcome {
  ok: boolean;
  written: number;
  error: string | null;
  detail: string[];
}

async function runShelves(deps: SuggestDeps): Promise<Outcome> {
  try {
    const result = await suggest(deps);
    // A log reader shows a JSON line by its `message`; without one the line is blank.
    console.log(
      JSON.stringify({ message: `suggest: wrote ${result.written}`, ok: true, ...result }),
    );
    const whole = result.written === BATCH_SIZE;
    if (!whole) console.error(`suggest: wrote ${result.written} of ${BATCH_SIZE}`);
    return {
      ok: whole,
      written: result.written,
      error: whole ? null : `wrote ${result.written} of ${BATCH_SIZE}`,
      detail: result.rejected,
    };
  } catch (error) {
    const known = error instanceof SuggestError;
    const line = known
      ? { ok: false, error: error.code, message: error.message, rejected: error.rejected }
      : { ok: false, error: "unexpected", message: String(error), rejected: [] as string[] };
    console.error(JSON.stringify(line));
    return {
      ok: false,
      written: 0,
      error: `${line.error}: ${line.message}`,
      detail: line.rejected,
    };
  }
}

if (import.meta.main) Deno.exit(await runOnce());
