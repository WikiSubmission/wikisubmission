import { SCRIPTURE_LEADS_WITHIN, type SearchHit } from "@ws/db/contract";

/** The body a hit belongs to: the Quran's appendices apart, else its section. */
export const bodyOf = (h: Pick<SearchHit, "source" | "section">): string =>
  h.source === "appendices" ? "appendices" : (h.section ?? "other");

/**
 * A scope's closest results as one list, as Everything orders its sections: a verse leads where it
 * comes within `SCRIPTURE_LEADS_WITHIN` of the closest, and no appendix stands ahead of the first
 * verse, since the appendices explain the verses. By meaning alone a long passage on a subject sits
 * nearer a short query than the verse that names it: for "thief", Appendix 37 outscored 5:38.
 */
export function scopeOrder<T extends Pick<SearchHit, "source" | "section" | "score">>(
  hits: readonly T[],
): T[] {
  const lead = (h: T) => (bodyOf(h) === "scripture" ? h.score / SCRIPTURE_LEADS_WITHIN : h.score);
  const sorted = [...hits].sort((a, b) => lead(b) - lead(a));
  const verse = sorted.findIndex((h) => bodyOf(h) === "scripture");
  if (verse <= 0) return sorted;
  const ahead = sorted.slice(0, verse).filter((h) => bodyOf(h) === "appendices");
  if (!ahead.length) return sorted;
  const rest = sorted.filter((h) => !ahead.includes(h));
  rest.splice(rest.indexOf(sorted[verse] as T) + 1, 0, ...ahead);
  return rest;
}
