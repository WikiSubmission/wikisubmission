/** A topic, theme or figure as a search names it: enough to match it and link to it. */
export interface NamedTopic {
  slug: string;
  title: string;
  kind: "topic" | "theme" | "figure";
  positions: number;
}

/** Words that name nothing on their own, left out when a query and a title are compared. */
const QUIET = new Set(["the", "a", "an", "of", "and", "in", "on", "to", "for"]);

/** A title's or a query's words, folded: lowercase, no marks or possessives, a plural as one. */
export const topicWords = (s: string): string[] =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !QUIET.has(w))
    .map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));

/** How many topics a search names at most, so they stand beside the results, not over them. */
export const NAMED_TOPICS = 3;

/**
 * The topics, themes and figures a query names, as a search shows the suras a query names: only
 * where the query is one, "angels" for Angels or "moses" for Moses, or holds one whole ("the
 * story of moses"), or names a word of a short title ("prayer" for Friday Prayer). Every word of
 * one side must stand in the other, so a passing word in a long question names nothing. The exact
 * name first, then the shorter title, then the most discussed; three at most.
 */
export function topicsNamed<T extends NamedTopic>(topics: readonly T[], query: string): T[] {
  const asked = topicWords(query);
  if (!asked.length || query.trim().length < 3) return [];
  const has = (words: string[], w: string) => words.includes(w);
  const ranked = topics.flatMap((t) => {
    const title = topicWords(t.title);
    if (!title.length) return [];
    const titleIn = title.every((w) => has(asked, w));
    const askedIn = asked.every((w) => has(title, w));
    const exact = titleIn && askedIn;
    // A query inside a title names it only where its words carry weight and the title is short.
    const named = askedIn && title.length <= 3 && asked.some((w) => w.length >= 4);
    // A title inside a query names it only where the query stays close to it.
    const held = titleIn && asked.length <= title.length + 3;
    if (!exact && !named && !held) return [];
    return [{ t, rank: exact ? 0 : held ? 1 : 2, size: title.length }];
  });
  return ranked
    .sort((a, b) => a.rank - b.rank || a.size - b.size || b.t.positions - a.t.positions)
    .slice(0, NAMED_TOPICS)
    .map((r) => r.t);
}
