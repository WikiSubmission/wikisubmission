import "server-only";
import type { Row } from "@ws/db";
import { cache } from "react";
import { publicLibrary } from "../library";
import { daily } from ".";

/** A topic as the directory and the front page's row list it. */
export interface TopicSummary {
  id: string;
  slug: string;
  title: string;
  /** A Library topic, or one of the Quran's themes or figures, which open on their passages. */
  kind: "topic" | "theme" | "figure";
  /** Approved positions readers may see under it. */
  positions: number;
  /** Published works filed under it. */
  works: number;
  /** The passages a theme's or a figure's page opens with. */
  passages: number;
}

/** A work as a topic's page names it: what the statements come from, or what is filed under it. */
export interface TopicWork {
  id: string;
  slug: string;
  title: string;
  format: string;
  /** Its credit line, as the catalog gives it; empty where it has none. */
  author: string;
}

/** A work filed under a topic, as Works lists it. */
export interface TopicFiled extends TopicWork {
  /** The day it was published, as the record knows it. */
  published_on?: string | null;
  /**
   * What it has to do with the topic, in a sentence: its description's first to name the topic,
   * else the statement it makes on it, else its description's opening. A database from before
   * the page's read carried it has none.
   */
  about?: string;
}

/** A position readers may see: its statement and the quotes the text still holds. */
export interface TopicPosition {
  id: string;
  statement: string;
  work: TopicWork;
  quotes: Array<Pick<Row<"ai_position_evidence">, "quote" | "location" | "part">>;
}

/**
 * A topic's page as `library_topic` reads it, the site's and the app's one read: the topic and its
 * kind, the approved entry, a theme's or a figure's account as kept, its passages, the statements
 * readers may see (his own works first, then by title as a reader counts, "Audio 2" before
 * "Audio 10"), and the works filed under it, the ones most about it first.
 */
export interface TopicView {
  id: string;
  slug: string;
  title: string;
  kind: TopicSummary["kind"];
  entry: { entry: string; model: string; positions: number } | null;
  account: { text: string; sources: unknown[] } | null;
  passages: string[];
  positions: TopicPosition[];
  works: TopicFiled[];
}

/** How many statements, or works, a topic's page shows at a time. */
const TOPIC_PAGE = 50;

/**
 * The order a topic's works lead in, by what they are: his books, then the appendices, then his
 * recorded talks, then the community's newsletter issues. A format not named here comes last.
 */
export const TOPIC_FORMATS = ["book", "document", "recording", "newsletter"] as const;
const RANK = (format: string) => {
  const at = (TOPIC_FORMATS as readonly string[]).indexOf(format);
  return at < 0 ? TOPIC_FORMATS.length : at;
};

/**
 * Every topic with its counts, a day's cache under the Quran's tag (which a dashboard edit to a
 * position clears), most positions first, then by name; a topic with nothing readers may see,
 * neither a statement, a work nor a passage, is left out.
 */
export const getTopics = cache(() =>
  daily(async (): Promise<TopicSummary[]> => {
    const { data, error } = await publicLibrary().rpc("library_topic_counts");
    if (error) throw new Error(`topics: ${error.message}`);
    return (data ?? [])
      .map((t) => ({
        id: t.topic_id,
        slug: t.slug,
        title: t.title,
        kind: t.kind as TopicSummary["kind"],
        positions: Number(t.positions),
        works: Number(t.works),
        passages: Number(t.passages),
      }))
      .filter((t) => t.positions > 0 || t.works > 0 || t.passages > 0)
      .sort((a, b) => b.positions - a.positions || a.title.localeCompare(b.title));
  }, "library-topics"),
);

/**
 * The topics for a page that is not about them (the front page's row, the sitemap): none when
 * the read fails, so a build or a page never fails for a row it can do without.
 */
export const getTopicsOrNone = cache(() =>
  getTopics().catch((error) => {
    console.warn(`topics unavailable, showing no row: ${String(error)}`);
    return [] as TopicSummary[];
  }),
);

/** One topic by its slug, from the same cached list; null when there is no such topic. */
export const getTopic = cache(
  async (slug: string) => (await getTopics()).find((t) => t.slug === slug) ?? null,
);

/**
 * A topic's page, read fresh, so a reviewer's change on the dashboard shows on the next load;
 * null for a slug that names no topic.
 */
export const readTopic = cache(async (slug: string): Promise<TopicView | null> => {
  const { data, error } = await publicLibrary().rpc("library_topic", { p_slug: slug });
  if (error) throw new Error(`topic ${slug}: ${error.message}`);
  if (!data) return null;
  const v = data as unknown as Omit<TopicView, "positions"> & {
    statements: Array<{
      id: string;
      statement: string;
      work: TopicWork;
      quotes: TopicPosition["quotes"];
    }>;
  };
  return {
    id: v.id,
    slug: v.slug,
    title: v.title,
    kind: v.kind,
    entry: v.entry,
    account: v.account,
    passages: v.passages,
    works: v.works,
    positions: v.statements
      .map((p) => ({ id: p.id, statement: p.statement, work: p.work, quotes: p.quotes }))
      .sort(
        (a, b) =>
          RANK(a.work.format) - RANK(b.work.format) ||
          a.work.title.localeCompare(b.work.title, "en", { numeric: true }) ||
          // Two works may share a title (two recordings named alike); the id keeps each together.
          a.work.id.localeCompare(b.work.id) ||
          a.statement.localeCompare(b.statement),
      ),
  };
});

/** How many there are of each kind of work, in the order kinds lead in (TOPIC_FORMATS). */
function kindsOf(formats: string[]) {
  const counts = new Map<string, number>();
  for (const f of formats) counts.set(f, (counts.get(f) ?? 0) + 1);
  return [...counts]
    .map(([format, count]) => ({ format, count }))
    .sort((a, b) => RANK(a.format) - RANK(b.format));
}

/**
 * A page of what a part of a topic lists, its statements or its works, narrowed to one kind of
 * work when `kind` names one, with how many each kind holds.
 */
export function topicPage<T>(
  all: T[],
  formatOf: (item: T) => string,
  page: number,
  kind?: string | undefined,
) {
  const shown = kind ? all.filter((item) => formatOf(item) === kind) : all;
  const pages = Math.max(1, Math.ceil(shown.length / TOPIC_PAGE));
  const at = Math.min(Math.max(1, page), pages);
  return {
    total: all.length,
    kinds: kindsOf(all.map(formatOf)),
    page: at,
    pages,
    items: shown.slice((at - 1) * TOPIC_PAGE, at * TOPIC_PAGE),
  };
}
