// What Claude can do while it answers a chat: search the library again in its own words, and read
// verses in full with their footnotes and headings. Passages a search finds join the ones already
// given, numbered on from them, so a citation means the same passage whichever search found it.
import { inert } from "./citations.ts";
import { AiError } from "./errors.ts";
import { publicDb } from "./library/db.ts";
import { positionPassage, searchPositions } from "./library/positions.ts";
import { type LibraryPassage, searchLibrary } from "./library/search.ts";
import type { ReaderTranslation } from "./reader-translation.ts";

const SOURCES = ["quran", "recordings", "newsletters", "appendices", "files", "books"] as const;

/** The tools as the Messages API reads them. */
export const TOOLS = [
  {
    name: "search_library",
    description:
      "Search the WikiSubmission library by meaning and by words: the Quran in Dr. Khalifa's translation with his footnotes, his introduction and appendices, his books, the Submitters Perspective issues of his lifetime, transcripts of his recorded lectures, and added files. Use it when the passages you have miss part of the question, to look for a related idea under other words (a synonym, the Quran's own term, a story's main figure), or to find what Dr. Khalifa said about a verse. Write the query as a short phrase or question. New passages come back numbered, ready to cite.",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "What to look for." },
        sources: {
          type: "array",
          items: { type: "string", enum: SOURCES },
          description: "Only these sources. Leave out to search everything.",
        },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "search_positions",
    description:
      "Search the positions WikiSubmission's editors reviewed: statements of what the Library's works explicitly teach, each with the words that establish it, drawn from the books, appendices, newsletters, sermons and recordings. Use it to check what the works teach on a point before answering from raw passages. Write the query as the teaching in a few words. Positions come back numbered as passages, ready to cite.",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "The teaching to look for." },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "read_verses",
    description:
      "Read a run of consecutive verses of one sura in full, with their section headings and footnotes. Use it for the context around a verse (what comes before and after), for a whole short passage or story, or to check a verse's exact words before quoting it. At most 40 verses at a time.",
    input_schema: {
      type: "object",
      properties: {
        chapter: { type: "integer", minimum: 1, maximum: 114 },
        from: { type: "integer", minimum: 1, description: "The first verse." },
        to: { type: "integer", minimum: 1, description: "The last verse, inclusive." },
      },
      required: ["chapter", "from", "to"],
      additionalProperties: false,
    },
  },
];

const SEARCH_COUNT = 8;
const MAX_VERSES = 40;

export interface ToolContext {
  /** Every passage given so far, in citation order: [1] is the first. */
  given: LibraryPassage[];
  describe: (p: LibraryPassage, n: number) => string;
  verseCount: (chapter: number) => number;
  /** The translation the reader's cards show, where a verse is to be given in it as well. */
  reader?: ReaderTranslation;
  /** Whether a search may reach the private sources; the answer's own setting. */
  includePrivate: boolean;
  work?: string;
  workChapter?: number;
  /** The sources the reader narrowed the answer to; a search never leaves them. */
  sources?: string[];
  /** The Library sections the reader narrowed the answer to; a search never leaves them. */
  sections?: string[];
  signal: AbortSignal;
}

/** Runs one tool call and says what it found, as text for Claude. Throws only on a bad input. */
export async function runTool(
  name: string,
  input: Record<string, unknown>,
  ctx: ToolContext,
): Promise<string> {
  if (name === "search_library") return await search(input, ctx);
  if (name === "search_positions") return await positions(input, ctx);
  if (name === "read_verses") return await readVerses(input, ctx);
  throw new AiError("input", `no tool named ${name}`);
}

async function search(input: Record<string, unknown>, ctx: ToolContext): Promise<string> {
  const query = typeof input.query === "string" ? input.query.trim().slice(0, 300) : "";
  if (!query) throw new AiError("input", "query is required");
  const asked = Array.isArray(input.sources)
    ? input.sources.filter((s): s is string => SOURCES.includes(s as (typeof SOURCES)[number]))
    : [];
  // Within the reader's narrowing: what Claude asked for of it, or all of it.
  const within = ctx.sources ? asked.filter((s) => ctx.sources?.includes(s)) : asked;
  const sources = ctx.sources && !within.length ? ctx.sources : within;
  const found = await searchLibrary(query, {
    count: SEARCH_COUNT,
    sources,
    ...(ctx.sections?.length ? { sections: ctx.sections } : {}),
    includePrivate: ctx.includePrivate,
    ...(ctx.work ? { work: ctx.work } : {}),
    signal: ctx.signal,
  });
  if (!found.length) return "Nothing found. Try other words, or a broader query.";
  await ctx.reader?.read(found);
  return found
    .map((p) => {
      const known =
        p.kind === "quran" && p.meta.footnote === true
          ? noteIndex(ctx.given, p.locator, p.public)
          : ctx.given.findIndex((g) => g.id === p.id);
      if (known >= 0) return `[${known + 1}] (already given above)`;
      ctx.given.push(p);
      return ctx.describe(p, ctx.given.length);
    })
    .join("\n\n");
}

async function positions(input: Record<string, unknown>, ctx: ToolContext): Promise<string> {
  const query = typeof input.query === "string" ? input.query.trim().slice(0, 300) : "";
  if (!query) throw new AiError("input", "query is required");
  const found = await searchPositions(query, {
    count: SEARCH_COUNT,
    ...(ctx.sections?.length ? { sections: ctx.sections } : {}),
    includePrivate: ctx.includePrivate,
    ...(ctx.work ? { work: ctx.work } : {}),
    signal: ctx.signal,
  });
  if (!found.length) return "No reviewed position on this. Search the library for his words on it.";
  return found
    .map((p) => {
      const passage = positionPassage(p);
      const known = ctx.given.findIndex((g) => g.id === passage.id);
      if (known >= 0) return `[${known + 1}] (already given above)`;
      ctx.given.push(passage);
      return ctx.describe(passage, ctx.given.length);
    })
    .join("\n\n");
}

// Search and the verse reader use different passage IDs for the same note.
function noteIndex(given: LibraryPassage[], key: string, visible: boolean) {
  return given.findIndex(
    (p) =>
      p.kind === "quran" && p.meta.footnote === true && p.public === visible && p.locator === key,
  );
}

/** A footnote fetched beside a verse needs its own number just as one found by search does. */
function describeNote(ctx: ToolContext, chapter: number, verse: number, body: string) {
  const locator = `${chapter}:${verse}`;
  const known = noteIndex(ctx.given, locator, true);
  if (known >= 0) return `[${known + 1}] ${locator}n (already given above)`;
  const sura = ctx.given.find((p) => p.public && p.kind === "quran" && p.meta.chapter === chapter);
  const note: LibraryPassage = {
    id: `footnote:${locator}`,
    source: "quran",
    kind: "quran",
    public: true,
    documentKey: `sura-${chapter}`,
    title: sura?.title ?? `Sura ${chapter}`,
    url: `/quran/${chapter}`,
    locator,
    body,
    meta: { chapter, verse, footnote: true },
    documentMeta: sura?.documentMeta ?? {
      chapter,
      ...(ctx.work ? { library_work: ctx.work } : {}),
    },
    score: 0,
  };
  ctx.given.push(note);
  return ctx.describe(note, ctx.given.length);
}

async function readVerses(input: Record<string, unknown>, ctx: ToolContext): Promise<string> {
  const chapter = Number(input.chapter);
  if (ctx.work && ctx.workChapter !== chapter)
    return "This conversation is limited to the selected Library work.";
  const last = ctx.verseCount(chapter);
  if (!Number.isInteger(chapter) || !last)
    throw new AiError("input", `there is no sura ${chapter}`);
  const from = Math.max(1, Math.trunc(Number(input.from)) || 1);
  const to = Math.min(last, Math.trunc(Number(input.to)) || from, from + MAX_VERSES - 1);
  if (from > last) throw new AiError("input", `sura ${chapter} has ${last} verses`);
  const db = publicDb();
  const { data: verses, error } = await db
    .from("quran_verses")
    .select(["verse_id", "verse_number", "english", ctx.reader?.column].filter(Boolean).join(","))
    .eq("chapter_number", chapter)
    .gte("verse_number", from)
    .lte("verse_number", to)
    .order("verse_number")
    .abortSignal(ctx.signal);
  if (error) throw new AiError("upstream", `verses: ${error.message}`);
  const rows = (verses ?? []) as unknown as Array<
    { verse_id: string; verse_number: number; english: string } & Partial<Record<string, string>>
  >;
  const ids = rows.map((v) => v.verse_id);
  const [notes, headings] = await Promise.all(
    (["quran_footnotes", "quran_subtitles"] as const).map(async (table) => {
      const { data, error } = await db
        .from(table)
        .select("verse_id,english")
        .in("verse_id", ids)
        .abortSignal(ctx.signal);
      if (error) throw new AiError("upstream", `${table}: ${error.message}`);
      return new Map((data ?? []).map((n) => [n.verse_id, n.english ?? ""]));
    }),
  );
  return rows
    .map((v) => {
      const heading = headings.get(v.verse_id);
      const note = notes.get(v.verse_id);
      return [
        heading ? `## ${inert(heading)}` : "",
        `(${chapter}:${v.verse_number}) ${inert(v.english)}`,
        ctx.reader ? ctx.reader.line(v[ctx.reader.column]) : "",
        note?.trim() ? describeNote(ctx, chapter, v.verse_number, note) : "",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n");
}
