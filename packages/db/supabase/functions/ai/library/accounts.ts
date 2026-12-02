// The accounts at the head of the themes', the figures' and the Library topics' pages (quran_overviews), written by
// the backend ahead of any visit: a page shows what is kept and never writes one. Each library
// run writes those a theme or a figure still lacks, a few at a time (`writeAccountAhead`), so a
// new theme or figure has its overview within a run or two of being made. One the model cannot write well is not kept, and the next
// run asks again.

import type { Db } from "../../_shared/db.ts";
import { readSubjects } from "../../_shared/subjects.ts";
import { writeAccountAhead } from "../tasks.ts";

/** How many accounts a run writes at most, so a run never spends much on them. */
export const ACCOUNTS_A_RUN = 3;

export async function writeMissingAccounts(
  db: Db,
  {
    signal,
    log,
    max = ACCOUNTS_A_RUN,
  }: { signal: AbortSignal; log: (line: string) => void; max?: number },
): Promise<{ written: number; failures: string[] }> {
  const [subjects, topics, kept] = await Promise.all([
    readSubjects(db, undefined, signal),
    db.from("library_topics").select("title").eq("kind", "topic").abortSignal(signal),
    db.from("quran_overviews").select("kind, name").in("kind", ["theme", "figure", "topic"]),
  ]);
  if (kept.error) return { written: 0, failures: [`accounts: ${kept.error.message}`] };
  if (topics.error) return { written: 0, failures: [`accounts: ${topics.error.message}`] };
  const have = new Set((kept.data ?? []).map((r) => `${r.kind}:${r.name}`));
  // The Library's own topics too, read for from the whole library, after the Quran's subjects.
  const pages = [
    ...subjects.map((s) => ({ kind: s.kind, title: s.title })),
    ...(topics.data ?? []).map((t) => ({ kind: "topic" as const, title: t.title })),
  ];
  const missing = pages.filter((s) => !have.has(`${s.kind}:${s.title}`)).slice(0, max);
  let written = 0;
  const failures: string[] = [];
  for (const s of missing) {
    if (signal.aborted) break;
    try {
      const account = await writeAccountAhead(s.kind, s.title, signal);
      if (account.useful) written += 1;
      else log(`ai account for ${s.kind} ${s.title}: not useful; the next run asks again`);
    } catch (error) {
      failures.push(
        `account for ${s.kind} ${s.title}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  return { written, failures };
}
