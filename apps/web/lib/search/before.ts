import type { SearchEntry, Visit } from "../history/index.ts";

/** One of history's latest, before a search: a thing looked at, or a search. */
export type Recent = { visit: Visit; at: string } | { search: SearchEntry; at: string };

/**
 * History's latest few of every kind, newest first, as the app's search lists them before a
 * search: the latest visits and the latest searches together, the newest `shown` of them.
 */
export function latestRecents(
  visits: readonly Visit[],
  searches: readonly SearchEntry[],
  shown = 5,
): Recent[] {
  return [
    ...visits.slice(0, shown).map((visit) => ({ visit, at: visit.last_at })),
    ...searches.slice(0, shown).map((search) => ({ search, at: search.searched_at })),
  ]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, shown);
}

/** Past this many letters a chat's title is cut at a word, so one chat never fills the row. */
const PILL_LETTERS = 32;

/** A chat's title as its pill says it; an untitled chat says so. */
export function pillTitle(title: string, untitled: string): string {
  const words = title.trim();
  if (!words) return untitled;
  if (words.length <= PILL_LETTERS) return words;
  const cut = words.slice(0, PILL_LETTERS);
  const space = cut.lastIndexOf(" ");
  return `${(space > 0 ? cut.slice(0, space) : cut).trim()}…`;
}
