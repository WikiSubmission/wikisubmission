"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { NOT_SAVED_SHORT } from "../../../content/errors";
import { authClient, requireViewer } from "../../../lib/auth/server";
import type { QuranKey, QuranTable } from "../../../lib/dashboard/quran-data";
import { GONE, NOT_YOURS, type Refusal, refusalOf } from "../../../lib/dashboard/refusals";
import { tabById } from "../../../lib/dashboard/tools";
import { CACHE_TAG } from "../../../lib/quran";

const TABLES: readonly QuranTable[] = [
  "quran_verses",
  "quran_subtitles",
  "quran_footnotes",
  "quran_words",
  "quran_chapters",
];

/** The longest words a field takes: a footnote runs long; a verse and a title less so. */
const LONGEST = 20_000;

/** The database's refusals, in the dashboard's words. */
const REFUSALS: ReadonlyArray<Refusal> = [
  ["changed since", "Changed since the page was drawn. Close this and open it again."],
  ["only a developer", "Only a developer changes the source words."],
  NOT_YOURS,
  GONE,
];

/** The reader's pages and both tools that show the Quran's data read it again. */
function refresh() {
  revalidateTag(CACHE_TAG, { expire: 0 });
  revalidatePath(tabById("data").href, "layout");
  revalidatePath(tabById("quran").href, "layout");
}

/**
 * One field of the Quran's data: the words it held when the page was drawn (`was`) and its words
 * now. The database checks who may change it and refuses a stale edit. Answers with what went
 * wrong, or null.
 */
export async function saveQuranText(
  table: QuranTable,
  key: QuranKey,
  column: string,
  was: string,
  next: string,
): Promise<string | null> {
  await requireViewer("contributor");
  if (!TABLES.includes(table) || !/^[a-z_]+$/.test(column)) return NOT_SAVED_SHORT;
  if (typeof next !== "string" || next.length > LONGEST) return `At most ${LONGEST} characters.`;
  const db = await authClient();
  const { error } = await db.rpc("save_quran_text", {
    p_table: table,
    p_key: key,
    p_column: column,
    p_was: was,
    p_value: next,
  });
  if (error) {
    const known = refusalOf(error, REFUSALS);
    if (!known) console.error("quran data:", error);
    return known ?? NOT_SAVED_SHORT;
  }
  refresh();
  return null;
}
