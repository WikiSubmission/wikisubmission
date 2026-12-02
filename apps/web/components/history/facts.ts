import { HISTORY_FINISHED, historyPage } from "../../content/history.ts";
import { finished, type Visit, verseRange } from "../../lib/history/index.ts";

/**
 * How far a visit got, as the app's History says it: Finished once read through; nothing for a
 * sura whose verses read already lead its row; the page a work was left on ("Page 12", a PDF's or
 * its text's); else the share read ("40%"), for an appendix, the introduction or a recording.
 * Undefined where it says nothing.
 */
export function howFar(
  v: Pick<Visit, "kind" | "ref" | "progress" | "began" | "reached">,
  verses?: number,
): string | undefined {
  if (finished(v, verses)) return HISTORY_FINISHED;
  if (v.kind === "chapter" && verseRange(Number(v.ref), v.began, v.reached)) return undefined;
  // A page of a PDF, or of a work's text read here.
  const page = v.reached ? /^(?:page|text):(\d{1,7})$/.exec(v.reached) : null;
  if (page?.[1]) return historyPage(page[1]);
  if (v.progress !== null && v.progress > 0) return `${Math.round(v.progress * 100)}%`;
  return undefined;
}

/** Words folded for finding: lower case, without accents, so "Ibrahim" finds "Ibrāhīm". */
const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * Whether a row is found by what was typed: every word typed appears somewhere in the row's text
 * together, in any order and any of its parts, as the app's field finds. Nothing typed finds all.
 */
export function matches(query: string, ...parts: Array<string | null | undefined>): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = fold(parts.filter(Boolean).join(" "));
  return words.every((w) => text.includes(w));
}

/**
 * The latest looks at the Quran, each thing once, at most `shown`, as the app's Explore lists
 * them under the book: a Library work is the Library's, not the book's.
 */
export function latestReadings<T extends Pick<Visit, "kind" | "ref">>(
  visits: readonly T[],
  shown: number,
): T[] {
  const seen = new Set<string>();
  const latest: T[] = [];
  for (const v of visits) {
    if (latest.length === shown) break;
    const key = `${v.kind} ${v.ref}`;
    if (v.kind === "work" || seen.has(key)) continue;
    seen.add(key);
    latest.push(v);
  }
  return latest;
}
