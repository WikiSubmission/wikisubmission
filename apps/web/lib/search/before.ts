import { latestSearches, latestVisits, type SearchEntry, type Visit } from "../history/index.ts";

/** A chat with SubmissionAI as Recent holds it: its id, its title and when it was last had. */
export interface RecentChat {
  id: string;
  title: string;
  updated: string;
}

/** One of history's latest, before a search: a thing looked at, a search, or a chat. */
export type Recent =
  | { visit: Visit; at: string }
  | { search: SearchEntry; at: string }
  | { chat: RecentChat; at: string };

/** The first of each, by its key, in the order given: a list newest first keeps the latest. */
function once<T>(list: readonly T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return list.filter((item) => {
    const k = key(item);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * History's latest few of every kind, newest first, as the app's Recent lists them: the latest
 * visits, searches and chats together, the newest `shown` of them, each thing looked at and each
 * search once, at its latest, however often history holds it.
 */
export function latestRecents(
  visits: readonly Visit[],
  searches: readonly SearchEntry[],
  chats: readonly RecentChat[] = [],
  shown = 5,
): Recent[] {
  return [
    ...once(latestVisits(visits), (v) => `${v.kind} ${v.ref}`)
      .slice(0, shown)
      .map((visit) => ({ visit, at: visit.last_at })),
    ...once(latestSearches(searches), (s) => s.query.trim().toLowerCase())
      .slice(0, shown)
      .map((search) => ({ search, at: search.searched_at })),
    ...chats.slice(0, shown).map((chat) => ({ chat, at: chat.updated })),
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
