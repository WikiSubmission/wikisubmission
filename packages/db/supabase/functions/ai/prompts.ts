// What an answer is given before the question: the prompts, as the dashboard's rows set them
// over the code's defaults, and the suras' verse counts, each read once and kept.

import { type AiPromptId, promptBodies } from "../_shared/contract/index.ts";
import { warn } from "../_shared/log.ts";
import { AiError } from "./errors.ts";
import { publicDb, serviceDb } from "./library/db.ts";

/**
 * The prompts, as the ai_prompts rows set them over the code's defaults, read at most once a
 * minute so an edit on the dashboard reaches the next answers without a deploy. A failed read
 * keeps the prompts it had, the defaults at the least: an answer is never refused for want of a
 * fresh prompt.
 */
const PROMPTS_MS = 60_000;
let prompts: { at: number; bodies: Record<AiPromptId, string> } = {
  at: 0,
  bodies: promptBodies([]),
};
/** Reads the prompts again on the next answer: a test sets rows between calls. */
export function forgetPrompts(): void {
  prompts = { at: 0, bodies: promptBodies([]) };
}
/**
 * Holds the prompts as given and reads them no more: a test run answers under one state of them
 * from its first question to its last, whatever is edited on the dashboard meanwhile.
 */
export function holdPrompts(bodies: Record<AiPromptId, string>): void {
  prompts = { at: Number.POSITIVE_INFINITY, bodies };
}
export async function loadPrompts(signal: AbortSignal): Promise<void> {
  if (Date.now() - prompts.at < PROMPTS_MS) return;
  try {
    const { data, error } = await serviceDb()
      .from("ai_prompts")
      .select("id, body")
      .abortSignal(signal);
    if (error) throw new Error(error.message);
    prompts = { at: Date.now(), bodies: promptBodies(data ?? []) };
  } catch (error) {
    if (signal.aborted) return;
    warn("ai prompts", error);
    prompts = { ...prompts, at: Date.now() };
  }
}

/**
 * Verses per sura, read once per process, for telling a real verse key from a made-up one. An
 * empty read (a key the table's policy hides it from) is an error and is not kept: kept, it would
 * drop every verse an answer cites until the process restarted.
 */
let verseCounts: Map<number, number> | null = null;
export async function counts(signal: AbortSignal): Promise<Map<number, number>> {
  if (verseCounts) return verseCounts;
  const { data, error } = await publicDb()
    .from("quran_chapters")
    .select("chapter_number,verse_count")
    .abortSignal(signal);
  if (error) throw new AiError("upstream", `verse counts: ${error.message}`);
  if (!data?.length) throw new AiError("upstream", "verse counts: quran_chapters gave no rows");
  verseCounts = new Map(
    (data ?? []).map((c: { chapter_number: number; verse_count: number }) => [
      c.chapter_number,
      c.verse_count,
    ]),
  );
  return verseCounts;
}

/** The prompt bodies as they stand: the rows' over the defaults, as the last read left them. */
export const promptsNow = (): Record<AiPromptId, string> => prompts.bodies;
