import { creditLine } from "../supabase/functions/_shared/contract/library.ts";
import { slug } from "../supabase/functions/_shared/contract/slug.ts";
import type { WsClient } from "./index.ts";
import type { Database } from "./types.gen.ts";

export type LibraryEntry = Database["public"]["Views"]["library_catalog"]["Row"];
export type LibraryTopic = Pick<
  Database["public"]["Tables"]["library_topics"]["Row"],
  "slug" | "title"
>;
/**
 * A work as a shelf shows it: its catalog row, the picture behind it where it has one (a
 * recording's), the articles an issue lists, by title, where its meta names them, and the topics
 * it is filed under.
 */
export type LibraryTile = LibraryEntry & {
  cover: string | null;
  contents: string[];
  topics: LibraryTopic[];
};
export const LIBRARY_FORMATS = [
  "scripture",
  "book",
  "recording",
  "newsletter",
  "article",
  "document",
] as const;
/** A work's credit line from its credits, in their order: "Dr. Rashad Khalifa (Translator)". */
export const libraryCreditLine = creditLine;

/**
 * A Library slug: a work's, a shelf's, a topic's or an author's, split at an apostrophe as the
 * database's `library_slug` makes them, so a topic added here is the one the AI's writers find.
 */
export const librarySlug = (title: string) => slug(title, 100, "split") || "work";

/**
 * A search's words with pattern and filter characters gone, so they can sit inside an ilike in a
 * PostgREST `or` filter, where a comma, a dot or a parenthesis would start another condition.
 */
export const libraryWords = (query: string | undefined) =>
  query?.trim()
    ? query
        .slice(0, 100)
        .replace(/[^\p{L}\p{N} -]/gu, " ")
        .trim()
    : "";

/** The most words a search is matched by; the rest of a long query is left out. */
const MOST_TERMS = 10;

/**
 * A search's words one by one, cleaned as `libraryWords` cleans them, each to be found somewhere
 * in a work's title or credit, as Music matches: so "quran hadith and islam" finds "Quran, Hadith
 * and Islam", and "god's message" finds "God's Message". `library_counts` splits the same way.
 */
export const libraryTerms = (query: string | undefined): string[] =>
  [
    ...new Set(
      libraryWords(query)
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w.toLowerCase()),
    ),
  ].slice(0, MOST_TERMS);

/**
 * A catalog read narrowed to the works holding every word of a search in their title or credit:
 * one `or` filter a word, which PostgREST joins with and.
 */
function matchingTerms<Q extends { or: (filters: string) => Q }>(
  read: Q,
  query: string | undefined,
): Q {
  let narrowed = read;
  for (const w of libraryTerms(query))
    narrowed = narrowed.or(`title.ilike.%${w}%,author.ilike.%${w}%`);
  return narrowed;
}

export type LibraryShelf = Database["public"]["Tables"]["library_shelves"]["Row"];
type TextPart = Database["public"]["Tables"]["library_text_parts"]["Row"];
export type LibrarySection = LibraryShelf & { series: LibraryShelf[] };

/**
 * The shelves in order: each section, with its series beneath it. A section without series holds
 * its works itself; a series always does. The shelves a work can live on are the leaves.
 */
export async function libraryShelves(db: WsClient): Promise<LibrarySection[]> {
  const { data, error } = await db
    .from("library_shelves")
    .select("*")
    .order("position")
    .order("title")
    .limit(500);
  if (error) throw error;
  const all = data ?? [];
  return all
    .filter((s) => !s.parent_id)
    .map((section) => ({ ...section, series: all.filter((s) => s.parent_id === section.id) }));
}

/** Where a shelf is shown (`library_shelves.visibility`): everywhere, the Library's own pages alone, or nowhere. */
export const SHELF_VISIBILITIES = ["visible", "reduced", "hidden"] as const;
export type ShelfVisibility = (typeof SHELF_VISIBILITIES)[number];

/**
 * What a shelf's cards say beside a title (`library_shelves.card_line`), chosen on the shelf's
 * sheet: `auto` works it out from what the record holds (who made the work, else its date, its
 * publisher, its shelf, its kind), the rest name the one thing to say, and `none` leaves the
 * title alone. A series on `auto` takes its section's choice; `library_catalog.card_line` is the
 * choice that applies to a work.
 */
export const SHELF_CARD_LINES = ["auto", "author", "date", "publisher", "kind", "none"] as const;
export type ShelfCardLine = (typeof SHELF_CARD_LINES)[number];

/** Whether a shelf stands on the Library's own pages, or with `front`, on the pages that lead to it. */
const shows = (shelf: LibraryShelf, front: boolean) =>
  front ? shelf.visibility === "visible" : shelf.visibility !== "hidden";

/**
 * The Library as its browsing surfaces show it: its own pages (the Library page, its bar, a
 * section's rows) take every shelf not set to be hidden; with `front`, the pages that lead to it
 * (the home page, the app's Explore) take only those visible, not the reduced. A section whose
 * series are all left out goes with them, rather than standing as a shelf of its own. Each stays
 * reachable by its own link.
 */
export const listedLibrary = (
  sections: LibrarySection[],
  { front = false }: { front?: boolean } = {},
): LibrarySection[] =>
  sections
    .filter((s) => shows(s, front))
    .flatMap((s) => {
      const series = s.series.filter((x) => shows(x, front));
      return s.series.length && !series.length ? [] : [{ ...s, series }];
    });

/** The shelves works sit on: a section's series, or the section itself where it has none. */
export const libraryLeaves = (section: LibrarySection) =>
  section.series.length ? section.series : [section];

/** How many works each shelf holds for a search, in one read, as the viewer may see them. */
export async function libraryCounts(db: WsClient, query?: string): Promise<Record<string, number>> {
  const { data, error } = await db.rpc("library_counts", {
    p_query: libraryTerms(query).join(" "),
  });
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((r) => [r.shelf_id, Number(r.total)]));
}

/**
 * What the whole Library lacks, for the dashboard's Needs attention row: how many works lack each
 * thing (`LIBRARY_GAPS`), in all and by shelf, among the works the words find. Read from the
 * catalog's rows (a few thousand at most) rather than one count a gap a shelf.
 */
export async function libraryGapCounts(
  db: WsClient,
  query?: string,
): Promise<{
  total: Record<LibraryGap, number>;
  byShelf: Record<LibraryGap, Record<string, number>>;
}> {
  // PostgREST caps each response. Count every page in a stable order.
  const read = (from: number) =>
    matchingTerms(
      db
        .from("library_catalog")
        .select("shelf_id,hosted,linked,author,description,ai_allowed,attention")
        .order("id")
        .range(from, from + 999),
      query,
    );
  const gaps = Object.keys(LIBRARY_GAPS) as LibraryGap[];
  const total = Object.fromEntries(gaps.map((g) => [g, 0])) as Record<LibraryGap, number>;
  const byShelf = Object.fromEntries(gaps.map((g) => [g, {}])) as Record<
    LibraryGap,
    Record<string, number>
  >;
  const lacks = (
    r: NonNullable<Awaited<ReturnType<typeof read>>["data"]>[number],
  ): LibraryGap[] => [
    ...(!r.hosted?.length && r.linked?.some((k) => HOSTABLE.includes(k)) ? ["file" as const] : []),
    ...(!r.author ? ["credit" as const] : []),
    ...(!r.description ? ["description" as const] : []),
    ...(r.ai_allowed === false ? ["ai" as const] : []),
    ...(r.attention ? ["check" as const] : []),
  ];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await read(from);
    if (error) throw error;
    for (const r of data ?? [])
      for (const gap of lacks(r)) {
        total[gap] += 1;
        if (r.shelf_id) byShelf[gap][r.shelf_id] = (byShelf[gap][r.shelf_id] ?? 0) + 1;
      }
    if (!data || data.length < 1000) break;
  }
  return { total, byShelf };
}

/** What a shelf draws a work with beyond its catalog row (`LibraryTile`). */
export interface LibraryExtras {
  cover: string | null;
  contents: string[];
}

/** How many of an issue's articles a card names. */
const CONTENTS_SHOWN = 3;

/**
 * The first articles an issue's meta lists, by title, as `pnpm db ai:write contents` or an
 * editor writes them (`contents`, each with a title, an author and a page); none otherwise.
 */
function libraryContentsOf(meta: unknown, most = CONTENTS_SHOWN): string[] {
  if (!Array.isArray(meta)) return [];
  return meta
    .flatMap((a) => {
      const title = a && typeof a === "object" ? (a as Record<string, unknown>).title : null;
      return typeof title === "string" && title.trim() ? [title.trim()] : [];
    })
    .slice(0, most);
}

/**
 * What a shelf draws works with beyond their rows, by work id, in one read of their meta: a
 * recording's YouTube thumbnail, from the `youtube_id` its import kept (the 640 by 480 frame is
 * the largest every video has; its 16:9 picture sits letterboxed in it, so a card crops it), and
 * the first articles an issue lists. Only recordings and newsletters are asked.
 */
export async function libraryExtras(
  db: WsClient,
  works: ReadonlyArray<LibraryEntry>,
): Promise<Record<string, LibraryExtras>> {
  const ids = works.flatMap((w) =>
    (w.format === "recording" || w.format === "newsletter") && w.id ? [w.id] : [],
  );
  if (!ids.length) return {};
  const { data, error } = await db
    .from("library_works")
    .select("id, youtube:meta->>youtube_id, contents:meta->contents")
    .in("id", ids);
  if (error) throw error;
  return Object.fromEntries(
    (data ?? []).map((r) => [
      r.id,
      {
        cover: r.youtube ? `https://i.ytimg.com/vi/${r.youtube}/sddefault.jpg` : null,
        contents: libraryContentsOf(r.contents),
      },
    ]),
  );
}

/**
 * A page of one shelf's works in the shelf's own order: by title, by number, oldest first or
 * newest first, each with its cover. Pages are numbered from 1. RLS decides which works the viewer
 * may see.
 */
/**
 * The kinds of link that point at a file the Library could keep: a work linked to one and holding
 * no copy lacks its file. A post, an issue read from its pages, a GitBook or the Quran has no file
 * anywhere to keep, so lacks none.
 */
const HOSTABLE: readonly string[] = ["pdf", "video", "audio"];

/** What a work may lack, as the dashboard's Works list filters for it. */
export const LIBRARY_GAPS = {
  file: "No file",
  credit: "Not credited",
  description: "No description",
  ai: "Not in AI",
  check: "Check",
} as const;
export type LibraryGap = keyof typeof LIBRARY_GAPS;

/** A gap the address names, or none. */
export const libraryGap = (raw: string | undefined): LibraryGap | undefined =>
  raw && Object.hasOwn(LIBRARY_GAPS, raw) ? (raw as LibraryGap) : undefined;

/** The topics works are filed under, by topic id, in one read. */
async function libraryTopicsOf(
  db: WsClient,
  works: ReadonlyArray<LibraryEntry>,
): Promise<Map<string, LibraryTopic>> {
  const ids = [...new Set(works.flatMap((w) => w.topic_ids ?? []))];
  if (!ids.length) return new Map();
  const { data, error } = await db.from("library_topics").select("id,slug,title").in("id", ids);
  if (error) throw error;
  return new Map(data.map(({ id, slug, title }) => [id, { slug, title }]));
}

async function libraryTiles(db: WsClient, rows: LibraryEntry[]) {
  const [extras, topics] = await Promise.all([libraryExtras(db, rows), libraryTopicsOf(db, rows)]);
  return rows.map(
    (r): LibraryTile => ({
      ...r,
      cover: (r.id && extras[r.id]?.cover) || null,
      contents: (r.id && extras[r.id]?.contents) || [],
      topics: (r.topic_ids ?? []).flatMap((id) => topics.get(id) ?? []),
    }),
  );
}

export async function recentLibrary(db: WsClient, shelves: string[], limit: number) {
  if (!shelves.length) return [];
  const { data, error } = await db
    .from("library_catalog")
    .select("*")
    .in("shelf_id", shelves)
    .order("created_at", { ascending: false })
    .order("id")
    .limit(limit);
  if (error) throw error;
  return libraryTiles(db, data);
}

export async function libraryEntries(
  db: WsClient,
  options: {
    shelf: string | string[];
    sort?: string | undefined;
    query?: string | undefined;
    /** Works of one kind alone (`LIBRARY_FORMATS`). */
    kind?: string | undefined;
    /** Works published in one year alone. */
    year?: number | undefined;
    /** Works filed under one topic alone. */
    topic?: string | undefined;
    /** Works that lack one thing (`LIBRARY_GAPS`), for the dashboard. */
    gap?: LibraryGap | undefined;
    page?: number | undefined;
    limit?: number | undefined;
  },
) {
  const limit = Math.max(1, Math.min(options.limit ?? 50, 100));
  const page = Math.max(1, Math.floor(options.page ?? 1));
  const catalog = db.from("library_catalog").select("*");
  let query = matchingTerms(
    typeof options.shelf === "string"
      ? catalog.eq("shelf_id", options.shelf)
      : catalog.in("shelf_id", options.shelf),
    options.query,
  );
  if (options.kind) query = query.eq("format", options.kind);
  if (options.year && Number.isInteger(options.year))
    query = query
      .gte("published_on", `${options.year}-01-01`)
      .lte("published_on", `${options.year}-12-31`);
  if (options.topic) query = query.contains("topic_ids", [options.topic]);
  switch (options.gap) {
    case "file":
      query = query.filter("hosted", "eq", "{}").overlaps("linked", [...HOSTABLE]);
      break;
    case "credit":
      query = query.or("author.is.null,author.eq.");
      break;
    case "description":
      query = query.eq("description", "");
      break;
    case "ai":
      query = query.eq("ai_allowed", false);
      break;
    case "check":
      query = query.not("attention", "is", null).neq("attention", "");
      break;
    default:
      break;
  }
  const sort = options.sort ?? "title";
  if (sort === "date_desc")
    query = query.order("published_on", { ascending: false, nullsFirst: false });
  else if (sort === "date_asc")
    query = query.order("published_on", { ascending: true, nullsFirst: false });
  if (sort !== "title") query = query.order("position", { ascending: true, nullsFirst: false });
  query = query
    .order("title")
    .order("id")
    .range((page - 1) * limit, page * limit);
  const { data, error } = await query;
  if (error) throw error;
  const rows = (data ?? []).slice(0, limit);
  return {
    rows: await libraryTiles(db, rows),
    more: (data ?? []).length > limit,
    page,
  };
}

/**
 * Works found by title or credit across every shelf, by title, a page at a time: what `?q=` on
 * the Library's front asks, where a section's or series' page asks `libraryEntries` of its own
 * shelf. Without words it finds nothing.
 */
export async function libraryFound(
  db: WsClient,
  options: {
    query: string;
    page?: number | undefined;
    limit?: number | undefined;
    /** Only the works shelved under this section, by slug; the site search's scope. */
    section?: string | undefined;
  },
) {
  const limit = Math.max(1, Math.min(options.limit ?? 50, 100));
  const page = Math.max(1, Math.floor(options.page ?? 1));
  if (!libraryTerms(options.query).length) return { rows: [] as LibraryTile[], more: false, page };
  let query = matchingTerms(db.from("library_catalog").select("*"), options.query);
  if (options.section) query = query.eq("section_slug", options.section);
  const { data, error } = await query
    .order("title")
    .order("id")
    .range((page - 1) * limit, page * limit);
  if (error) throw error;
  const rows = (data ?? []).slice(0, limit);
  return {
    rows: await libraryTiles(db, rows),
    more: (data ?? []).length > limit,
    page,
  };
}

/**
 * What a shelf holds to choose by: the kinds of work on it and the years its works were
 * published, each with how many, from the catalog's rows (a shelf has at most a few thousand).
 * Each is counted under the other's choice and the search, so no chip leads to nothing: the
 * kinds among the year chosen, the years among the kind chosen. A choice the address names that
 * holds none stays, at none, so it can still be let go.
 */
export async function libraryFacets(
  db: WsClient,
  shelf: string,
  chosen: { kind?: string | undefined; year?: number | undefined; query?: string | undefined } = {},
) {
  const { data, error } = await matchingTerms(
    db.from("library_catalog").select("format,published_on").eq("shelf_id", shelf).limit(5000),
    chosen.query,
  );
  if (error) throw error;
  const kinds = new Map<string, number>();
  const years = new Map<number, number>();
  for (const r of data ?? []) {
    const y = Number(r.published_on?.slice(0, 4));
    if (r.format && (!chosen.year || y === chosen.year))
      kinds.set(r.format, (kinds.get(r.format) ?? 0) + 1);
    if (y && (!chosen.kind || r.format === chosen.kind)) years.set(y, (years.get(y) ?? 0) + 1);
  }
  if (chosen.kind && !kinds.has(chosen.kind)) kinds.set(chosen.kind, 0);
  if (chosen.year && !years.has(chosen.year)) years.set(chosen.year, 0);
  return {
    kinds: [...kinds].sort((a, b) => b[1] - a[1]).map(([kind, n]) => ({ kind, n })),
    years: [...years].sort((a, b) => b[0] - a[0]).map(([year, n]) => ({ year, n })),
  };
}

/** A work with its files and topics. */
export async function libraryWork(db: WsClient, id: string) {
  const [work, resources, topics, authors] = await Promise.all([
    db.from("library_works").select("*").eq("id", id).maybeSingle(),
    db.from("library_resources").select("*").eq("work_id", id).order("created_at").limit(100),
    db
      .from("library_work_topics")
      .select("library_topics(id,code,slug,title)")
      .eq("work_id", id)
      .limit(100),
    db
      .from("library_work_authors")
      .select("position,role,library_authors(id,code,name)")
      .eq("work_id", id)
      .order("position")
      .limit(100),
  ]);
  if (work.error) throw work.error;
  if (resources.error) throw resources.error;
  if (topics.error) throw topics.error;
  if (authors.error) throw authors.error;
  return {
    work: work.data,
    resources: resources.data ?? [],
    topics: (topics.data ?? []).flatMap((t) => (t.library_topics ? [t.library_topics] : [])),
    authors: (authors.data ?? []).flatMap((a) =>
      a.library_authors ? [{ ...a.library_authors, role: a.role }] : [],
    ),
  };
}

/** A page of a work's text, in order, with how many parts it has in all. */
/** One entry of a work's contents: a heading its import marked as a chapter (1) or a section (2). */
export interface LibraryOutlineEntry {
  position: number;
  title: string;
  depth: 1 | 2;
}

/**
 * A work's contents across all its text, in order: the headings an import marked with their depth
 * (`outline` in a part's meta, as a GitBook's pages are). Empty for a work whose import marked none.
 */
export async function libraryOutline(db: WsClient, work: string): Promise<LibraryOutlineEntry[]> {
  const { data, error } = await db
    .from("library_text_parts")
    .select("position, body, depth:meta->outline")
    .eq("work_id", work)
    .not("meta->outline", "is", null)
    .order("position")
    .limit(2000);
  if (error) throw error;
  return (data ?? []).flatMap((r) =>
    r.depth === 1 || r.depth === 2 ? [{ position: r.position, title: r.body, depth: r.depth }] : [],
  );
}

/**
 * One page of a work read by its contents: the parts from an entry's heading up to the next
 * entry's, its text and the deeper pages folded into it. `until` is the next entry's position, or
 * none for the last.
 */
export async function librarySection(
  db: WsClient,
  work: string,
  from: number,
  until: number | null,
): Promise<TextPart[]> {
  const parts: TextPart[] = [];
  for (;;) {
    let read = db
      .from("library_text_parts")
      .select("*")
      .eq("work_id", work)
      .gte("position", parts.at(-1) ? (parts.at(-1)?.position ?? from) + 1 : from)
      .order("position")
      .limit(1000);
    if (until !== null) read = read.lt("position", until);
    const { data, error } = await read;
    if (error) throw error;
    parts.push(...(data ?? []));
    if ((data ?? []).length < 1000) return parts;
  }
}

export async function libraryText(db: WsClient, work: string, page = 1, limit = 100) {
  const size = Math.max(1, Math.min(limit, 200));
  const at = Math.max(1, Math.floor(page));
  const { data, error, count } = await db
    .from("library_text_parts")
    .select("*", { count: "exact" })
    .eq("work_id", work)
    .order("position")
    .range((at - 1) * size, at * size - 1);
  // A page past the last (an old link, a hand-typed address) is an empty page, not a failure:
  // PostgREST refuses a range past the end with PGRST103 and no count, so the count is read on
  // its own, for the page to send the reader to the last there is.
  if (error?.code === "PGRST103") {
    const all = await db
      .from("library_text_parts")
      .select("id", { count: "exact", head: true })
      .eq("work_id", work);
    if (all.error) throw all.error;
    const total = all.count ?? 0;
    return { parts: [], total, page: at, pages: Math.ceil(total / size) };
  }
  if (error) throw error;
  return { parts: data ?? [], total: count ?? 0, page: at, pages: Math.ceil((count ?? 0) / size) };
}
