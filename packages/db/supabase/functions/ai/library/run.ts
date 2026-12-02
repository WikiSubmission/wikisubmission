// Runs the indexer once and exits: the shape a scheduled task expects, and what
// `pnpm db ai:index` runs locally. `--source=recordings` (repeatable) limits the run; `--force`
// embeds everything again. The run is recorded in ai_runs as it starts, where the dashboard shows
// it in progress, and finished as it ends; a run with any failure exits non-zero so the host marks
// it. A run that starts while one is still going exits at once, and the database admits one open
// run (ai_runs_one_open), so two that start at once never both embed the same documents; a run
// the host killed without a word is marked interrupted by the next (admission.ts). The run has
// a deadline (AI_INDEX_MINUTES, 50 by default: inside the hourly schedule), after which what is
// not reached is recorded as such; and a host that stops it (SIGTERM) gets the run recorded as
// interrupted. Before the index, a full run imports the blogs' new posts and the newsletter's new
// issues into the Library (`new-works.ts`), each with its description, so the index takes them in
// the same run; after it,
// a full run writes the accounts a theme or a figure still lacks (`accounts.ts`), a few a run.

import type { Db } from "../../_shared/db.ts";
import { env } from "../../_shared/env.ts";
import { warn } from "../../_shared/log.ts";
import type { Database } from "../../_shared/types.gen.ts";

type Update = Database["public"]["Tables"]["ai_runs"]["Update"];

import { writeMissingAccounts } from "./accounts.ts";
import { beginRun } from "./admission.ts";
import { BATCH_MS, serviceDb } from "./db.ts";
import { indexLibrary } from "./indexer.ts";
import { importNewWorks } from "./new-works.ts";

const args = Deno.args;
const sources = args
  .filter((a) => a.startsWith("--source="))
  .map((a) => a.slice("--source=".length));
const force = args.includes("--force");
const startedAt = new Date().toISOString();
const minutes = Number(env("AI_INDEX_MINUTES", "optional")) || 50;
/** A run older than its deadline and still unfinished was killed without a word. */
const STALE_MS = (minutes + 10) * 60_000;
const deadline = new AbortController();
Deno.unrefTimer(setTimeout(() => deadline.abort(), minutes * 60_000));
// Null until the environment gives a client, so a missing variable is still one JSON line below.
let db: Db | null = null;
/** This run's row, once begun. */
let runId: string | null = null;

/** A log reader shows a JSON line by its `message` and `level`; without them the line is blank. */
const say = (
  message: string,
  level: "info" | "warn" | "error",
  more: Record<string, unknown> = {},
) => console.log(JSON.stringify({ message, level, ...more }));

/** Finishes this run's row with how it went; without a row, the line printed is the record. */
async function finish(row: Omit<Update, "started_at" | "finished_at">) {
  if (!db || !runId) return;
  const { error } = await db
    .from("ai_runs")
    .update({ ...row, finished_at: new Date().toISOString() })
    .eq("id", runId);
  if (error) {
    warn("ai index: the run was not recorded", error.message);
  }
}

// The host stopping the run (a deploy, a timeout) is recorded before the process goes, so the
// dashboard never shows an hour with no run and no reason.
try {
  Deno.addSignalListener("SIGTERM", async () => {
    await finish({
      ok: false,
      sources,
      error: "interrupted: the host stopped the run",
    });
    Deno.exit(1);
  });
} catch {
  // A platform without the signal; the run goes on without the note.
}

try {
  db = serviceDb(BATCH_MS);
  const admission = await beginRun(db, { startedAt, sources, staleMs: STALE_MS });
  if (!admission.admitted) {
    if (admission.reason === "another run") {
      say(`ai index: ${admission.message}; this one leaves`, "info", { ok: true, skipped: true });
      Deno.exit(0);
    }
    say(`ai index refused: ${admission.message}`, "error", { ok: false });
    Deno.exit(1);
  }
  runId = admission.id;
  const posts = sources.length
    ? { imported: 0, described: 0, failures: [] }
    : await importNewWorks(db, {
        signal: deadline.signal,
        log: (line) => console.log(line),
      });
  const result = await indexLibrary(db, {
    sources,
    force,
    positions: true,
    signal: deadline.signal,
    log: (line) => console.log(line),
  });
  const accounts = sources.length
    ? { written: 0, failures: [] }
    : await writeMissingAccounts(db, {
        signal: deadline.signal,
        log: (line) => console.log(line),
      });
  result.failures.unshift(...posts.failures);
  result.failures.push(...accounts.failures);
  const ok = result.failures.length === 0;
  await finish({
    ok,
    sources: result.sources,
    documents_seen: result.documentsSeen,
    documents_changed: result.documentsChanged,
    documents_removed: result.documentsRemoved,
    passages_embedded: result.passagesEmbedded,
    positions_embedded: result.positionsEmbedded,
    documents_failed: result.documentsFailed,
    error: ok ? null : `${result.failures.length} failed`,
    detail: result.failures,
  });
  say(
    ok
      ? `ai index: ${posts.imported} posts imported (${posts.described} described), ${result.passagesEmbedded} passages and ${result.positionsEmbedded} positions embedded, ${accounts.written} accounts written`
      : `ai index failed: ${result.failures.join("; ")}`,
    ok ? "info" : "error",
    {
      ok,
      postsImported: posts.imported,
      postsDescribed: posts.described,
      accountsWritten: accounts.written,
      ...result,
    },
  );
  if (!ok) Deno.exit(1);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(
    JSON.stringify({
      message: `ai index failed: ${message}`,
      level: "error",
      ok: false,
    }),
  );
  await finish({ ok: false, sources, error: message });
  Deno.exit(1);
}
