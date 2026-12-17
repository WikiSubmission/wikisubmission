import type { TopicSummary } from "./topics";

/** The orders every topic may be read in: the most statements first, by name, the most works first. */
export const TOPIC_SORTS = { statements: "Statements", name: "Name", works: "Works" } as const;
export type TopicSort = keyof typeof TOPIC_SORTS;

/** The order an address names, the most statements first where it names none. */
export const topicSort = (raw: unknown): TopicSort =>
  typeof raw === "string" && Object.hasOwn(TOPIC_SORTS, raw) ? (raw as TopicSort) : "statements";

/** The topics whose name holds the words looked for, in an order; a tie goes by name. */
export function topicsIn(
  topics: readonly TopicSummary[],
  sort: TopicSort,
  query: string,
): TopicSummary[] {
  const needle = query.trim().toLowerCase();
  const byName = (a: TopicSummary, b: TopicSummary) => a.title.localeCompare(b.title, "en");
  return topics
    .filter((t) => !needle || t.title.toLowerCase().includes(needle))
    .sort((a, b) =>
      sort === "name"
        ? byName(a, b)
        : sort === "works"
          ? b.works - a.works || byName(a, b)
          : b.positions - a.positions || byName(a, b),
    );
}
