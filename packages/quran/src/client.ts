import type { Returns, Row, WsClient } from "@ws/db";
import type { ShelfKind, ShelfSection } from "@ws/db/contract";
import type { Block, BookDocument } from "./documents.ts";
import {
  CHAPTER_COUNT,
  footnoteVerses,
  formatKey,
  hasFootnoteMark,
  isRange,
  plainText,
  stripSentinels,
  type VerseKey,
  type VerseRange,
} from "./keys.ts";
import { chapterTitleColumn, DEFAULT_TRANSLATION, type Translation } from "./translations.ts";
import {
  type Root,
  type RootVerses,
  toRoot,
  toRootVerses,
  toVerseWords,
  type VerseWords,
} from "./words.ts";

export interface Chapter {
  number: number;
  /** The title in the requested translation, falling back to English. */
  title: string;
  titleEnglish: string;
  titleArabic: string;
  transliterated: string;
  verses: number;
  revelationOrder: number;
}

/**
 * The suras a phrase names: those whose title, English title or transliteration holds it, ignoring
 * case. The word search lists them first, and the site's search leads with them.
 */
export function chaptersNamed(all: Chapter[], phrase: string): Chapter[] {
  const needle = phrase.trim().toLowerCase();
  if (!needle) return [];
  return all.filter((c) =>
    [c.title, c.titleEnglish, c.transliterated].some((name) => name.toLowerCase().includes(needle)),
  );
}

export interface Verse {
  key: string;
  chapter: number;
  verse: number;
  index: number;
  arabic: string;
  /** The text in the requested translation, with the footnote mark kept where a footnote attaches. */
  text: string;
  /** The same text without the mark. */
  plain: string;
  transliterated: string;
  /**
   * The notes on this verse, sentinels and leading keys removed: those stored with it, and, when
   * it is read without the verse a note on several verses is stored with, that note too.
   */
  footnotes: string[];
  /** A subtitle that begins at this verse. */
  subtitle?: string;
  /** Verse text in appended translations, in the order asked for. Subtitles and footnotes stay in the primary. */
  alternates: Array<{ translation: Translation; text: string }>;
}

export interface ChapterReading {
  chapter: Chapter;
  verses: Verse[];
}

export interface Suggestion {
  slot: string;
  section: ShelfSection;
  kind: ShelfKind;
  title: string;
  note: string;
  chapter: number | null;
  verse: number | null;
  appendix: number | null;
  /** For a search card, the words it searches for: a theme's or a figure's, its passages. */
  query: string | null;
  /** For a theme or a figure, the slug of the topic it opens. */
  topic: string | null;
  generatedAt: string;
}

/**
 * A note on a verse, written ahead by the ai service: what it says in a sentence, the verses
 * elsewhere that bear on it most (keys, strongest first), and its topics.
 */
export interface VerseNote {
  key: string;
  gist: string;
  related: string[];
  topics: string[];
}

/** The pages an account heads, as quran_overviews names them. */
export type AccountKind = "figure" | "theme" | "sura" | "document";

export interface SearchHit {
  key: string;
  chapter: number;
  verse: number;
  text: string;
  chapterTitle: string;
  /** Higher is a closer match: the whole phrase, then how often the words occur. */
  score: number;
}

export interface SearchSegment {
  /** The closest matches first, capped by the limit. */
  items: SearchHit[];
  /** How many matched in all. */
  total: number;
}

/** A block of the introduction or an appendix that holds every word. */
export interface DocumentHit {
  /** "introduction" or "appendix-N". */
  document: string;
  /** The appendix number, 0 for the introduction. */
  number: number;
  title: string;
  /** The block's place in its document, for a link straight to it. */
  block: number;
  /** The book page the block starts on. */
  page: string;
  /** The whole block; a view shows the sentences around the match (excerpt). */
  text: string;
  score: number;
}

export interface SearchResult {
  query: string;
  /** Suras whose name or transliteration contains the query. */
  chapters: Chapter[];
  verses: SearchSegment;
  subtitles: SearchSegment;
  footnotes: SearchSegment;
  /** The introduction and the appendices, in English; empty when the search is in one sura. */
  documents: { items: DocumentHit[]; total: number };
}

export interface SearchOptions {
  /** Narrow every segment to one sura. */
  chapter?: number | undefined;
  /** Per segment. */
  limit?: number | undefined;
}

const EMPTY: SearchSegment = { items: [], total: 0 };

/**
 * Changed when a value a read returns changes shape, so an app that caches the reads can key its
 * entries by it and never read a cache filled by older code as the new shape.
 */
export const QURAN_SHAPE = "2026-09-26";

/** A root study's verses load this many at a time; quran_root_verses allows up to 200. */
export const ROOT_VERSES_PAGE = 40;

/** What search_quran and search_quran_documents read at most; see their migrations. */
export const MAX_SEARCH_WORDS = 12;
export const MAX_SEARCH_ROWS = 500;

/** What one read of a document's blocks asks for: `max_rows` in the database's `config.toml`. */
const BLOCKS_PAGE = 1000;

/**
 * A read sent as GET rather than POST: the functions only read (stable), and a GET is one a
 * browser and the web server's fetch may send again when a connection drops on the way, which a
 * POST never is. Search takes a list, which a GET's query does not carry plainly, so it posts.
 */
const READ = { get: true } as const;

/**
 * How many keys one `.in()` read sends. PostgREST takes the list in the URL, and a reader's
 * bookmarks or a long note's related verses would otherwise grow it past what a proxy accepts.
 */
const IN_KEYS = 200;

/** The distinct keys in reads of at most IN_KEYS each. */
function keyChunks(keys: string[]): string[][] {
  const unique = [...new Set(keys)];
  const out: string[][] = [];
  for (let i = 0; i < unique.length; i += IN_KEYS) out.push(unique.slice(i, i + IN_KEYS));
  return out;
}

/**
 * Rows whose column list is built from a translation's name, which the client cannot type, read
 * as records.
 */
const records = (data: unknown): Array<Record<string, unknown>> =>
  Array.isArray(data) ? data : [];

/** A document or appendix title without the verse reference the book prints after it. */
const withoutReference = (title: string) => title.replace(/\s*\[[^\]]*\]\s*$/, "");

function toChapter(row: Row<"quran_chapters">, t: Translation): Chapter {
  const col = chapterTitleColumn(t);
  const localized = (row as Record<string, unknown>)[col];
  return {
    number: row.chapter_number,
    title: typeof localized === "string" && localized ? localized : row.title_english,
    titleEnglish: row.title_english,
    titleArabic: row.title_arabic,
    transliterated: row.title_transliterated,
    verses: row.verse_count,
    revelationOrder: row.revelation_order,
  };
}

/**
 * Verse rows with their footnotes and subtitles attached, as the reader shows them. A note sits
 * under the verse it is stored with when that verse is read. Read without it, as one verse or a
 * part of the sura, a note on several verses ("±45:6-7") sits under the first verse it speaks to
 * that carries a mark, so the mark on 45:7 read alone has its note.
 */
function toVerses(
  chapter: number,
  rows: unknown,
  footnotes: unknown,
  subtitles: unknown,
  t: Translation,
  extra: Translation[],
): Verse[] {
  const read = records(rows);
  const present = new Set(read.map((r) => Number(r.verse_number)));
  const notesByVerse = new Map<number, string[]>();
  for (const f of records(footnotes)) {
    const text = String(f[t] ?? "");
    if (!text) continue;
    const home = Number(f.verse_number);
    let at: number | undefined = present.has(home) ? home : undefined;
    if (at === undefined) {
      const covered = new Set(footnoteVerses(String(f.english ?? text), chapter));
      const first = read.find(
        (r) => covered.has(Number(r.verse_number)) && hasFootnoteMark(String(r[t] ?? "")),
      );
      at = first ? Number(first.verse_number) : undefined;
    }
    if (at === undefined) continue;
    notesByVerse.set(at, [...(notesByVerse.get(at) ?? []), stripSentinels(text)]);
  }
  const subtitleByVerse = new Map<number, string>();
  for (const s of records(subtitles)) {
    // A subtitle can carry the mark of the verse's footnote; the footnote is shown with the
    // verse, so the subtitle drops it rather than showing a mark of its own.
    const text = plainText(String(s[t] ?? ""));
    if (text) subtitleByVerse.set(Number(s.verse_number), text);
  }
  return read.map((r) => {
    const verse = Number(r.verse_number);
    const subtitle = subtitleByVerse.get(verse);
    return {
      key: String(r.verse_id),
      chapter: Number(r.chapter_number),
      verse,
      index: Number(r.verse_index),
      arabic: String(r.arabic),
      text: String(r[t] ?? "").trim(),
      plain: plainText(String(r[t] ?? "")),
      transliterated: String(r.transliterated ?? ""),
      footnotes: notesByVerse.get(verse) ?? [],
      alternates: extra.map((a) => ({ translation: a, text: plainText(String(r[a] ?? "")) })),
      ...(subtitle ? { subtitle } : {}),
    };
  });
}

/**
 * Typed reads for the Quran. Construct once per request with the app's client. Every method
 * throws on a database error so the caller decides how to fail. The methods close over the
 * client rather than reaching each other through `this`, so one can be passed or destructured.
 */
export function createQuran(db: WsClient) {
  const fail = (what: string, error: { message: string } | null) =>
    new Error(`quran: ${what}: ${error?.message ?? "unknown"}`);

  /**
   * A chapter's verses, or a range of them, with footnotes and subtitles attached. `extra` adds
   * further translations of the verse text only.
   */
  async function readVerses(
    chapter: number,
    range: [number, number] | null,
    t: Translation,
    extra: Translation[],
  ): Promise<Verse[]> {
    const read = (table: "quran_verses" | "quran_subtitles", columns: string) => {
      const q = db.from(table).select(columns).eq("chapter_number", chapter);
      return (range ? q.gte("verse_number", range[0]).lte("verse_number", range[1]) : q).order(
        "verse_number",
      );
    };
    // A note can speak to verses beside the one it is stored with, so a part of a sura reads all
    // of the sura's notes, with the English heads that say which verses each reaches.
    const noteColumns = [
      "verse_number",
      ...new Set([t, ...(range ? ["english" as const] : [])]),
    ].join(", ");
    const where = range ? formatKey(chapter, range[0]) : String(chapter);
    const [verses, footnotes, subtitles] = await Promise.all([
      read(
        "quran_verses",
        `verse_id, chapter_number, verse_number, verse_index, arabic, transliterated, ${[t, ...extra].join(", ")}`,
      ),
      db
        .from("quran_footnotes")
        .select(noteColumns)
        .eq("chapter_number", chapter)
        .order("verse_number"),
      read("quran_subtitles", `verse_number, ${t}`),
    ]);
    if (verses.error) throw fail(`verses ${where}`, verses.error);
    if (footnotes.error) throw fail(`footnotes ${where}`, footnotes.error);
    if (subtitles.error) throw fail(`subtitles ${where}`, subtitles.error);
    return toVerses(chapter, verses.data, footnotes.data, subtitles.data, t, extra);
  }

  async function chapters(t: Translation = DEFAULT_TRANSLATION): Promise<Chapter[]> {
    const { data, error } = await db.from("quran_chapters").select("*").order("chapter_number");
    if (error) throw fail("chapters", error);
    return data.map((r) => toChapter(r, t));
  }

  async function chapter(n: number, t: Translation = DEFAULT_TRANSLATION): Promise<Chapter | null> {
    if (n < 1 || n > CHAPTER_COUNT) return null;
    const { data, error } = await db
      .from("quran_chapters")
      .select("*")
      .eq("chapter_number", n)
      .maybeSingle();
    if (error) throw fail(`chapter ${n}`, error);
    return data ? toChapter(data, t) : null;
  }

  /**
   * A whole chapter with footnotes and subtitles attached to their verses. `also` appends
   * further translations of the verse text only.
   */
  async function reading(
    n: number,
    t: Translation = DEFAULT_TRANSLATION,
    also: Translation[] = [],
  ): Promise<ChapterReading | null> {
    const found = await chapter(n, t);
    if (!found) return null;
    const verses = await readVerses(
      n,
      null,
      t,
      also.filter((a) => a !== t),
    );
    return { chapter: found, verses };
  }

  /**
   * One verse, or a range within a chapter, read on its own: the verse peek asks for one verse
   * of Sura 2 and should not pay for 286.
   */
  async function verses(
    k: VerseKey | VerseRange,
    t: Translation = DEFAULT_TRANSLATION,
  ): Promise<Verse[]> {
    if (k.chapter < 1 || k.chapter > CHAPTER_COUNT) return [];
    const range: [number, number] = isRange(k) ? [k.from, k.to] : [k.verse, k.verse];
    return readVerses(k.chapter, range, t, []);
  }

  /**
   * A sura's words, verse by verse, the Basmalah as verse 0 where the sura has one; or one
   * verse's alone.
   */
  async function words(n: number, verse?: number): Promise<VerseWords[]> {
    if (n < 1 || n > CHAPTER_COUNT) return [];
    const { data, error } = await db.rpc(
      "quran_chapter_words",
      { p_chapter: n, ...(verse === undefined ? {} : { p_only_verse: verse }) },
      READ,
    );
    if (error) throw fail(`words ${n}`, error);
    return toVerseWords(data ?? []);
  }

  /** A root's senses and forms over the numbered verses; null when no word has it. */
  async function root(root: string): Promise<Root | null> {
    const { data, error } = await db.rpc("quran_root", { p_root: root }, READ);
    if (error) throw fail(`root ${root}`, error);
    return toRoot(root, data ?? []);
  }

  /**
   * The numbered verses using a root, in book order, a page at a time. `form` narrows to one of
   * the root's forms, as `root` lists them.
   */
  async function rootVerses(
    root: string,
    {
      form,
      t = DEFAULT_TRANSLATION,
      skip = 0,
      limit = ROOT_VERSES_PAGE,
    }: { form?: string | undefined; t?: Translation; skip?: number; limit?: number } = {},
  ): Promise<RootVerses> {
    const { data, error } = await db.rpc(
      "quran_root_verses",
      {
        p_root: root,
        p_translation: t,
        p_skip: skip,
        p_max_rows: limit,
        ...(form ? { p_form: form } : {}),
      },
      READ,
    );
    if (error) throw fail(`root verses ${root}`, error);
    const verses = toRootVerses(data ?? []);
    return { ...verses, items: verses.items.map((v) => ({ ...v, text: plainText(v.text) })) };
  }

  /**
   * Case-insensitive search where every word must appear, across verses, subtitles and footnotes
   * in the given translation, plus suras whose names match. A word in quotes stands whole
   * ("read" finds no bread), which the database reads from the quotes. Each segment is ranked in
   * the database over the whole book (the phrase first, then occurrences, ties in verse order) and
   * capped. Verse keys and sura numbers are the caller's job.
   */
  async function search(
    query: string,
    t: Translation = DEFAULT_TRANSLATION,
    { chapter, limit = 100 }: SearchOptions = {},
  ): Promise<SearchResult> {
    // The words go as they were typed, for the database to fold (`search_fold`). Lowercased here
    // first, a typed İ becomes an i with a combining dot, which that fold leaves alone and no
    // verse holds.
    const words = query.trim().split(/\s+/).filter(Boolean);
    const empty: SearchResult = {
      query,
      chapters: [],
      verses: EMPTY,
      subtitles: EMPTY,
      footnotes: EMPTY,
      documents: { items: [], total: 0 },
    };
    if (!words.length || words.join("").length < 2) return empty;
    // The database reads only the first twelve words, so the phrase it ranks by is cut to the
    // same twelve.
    const bounded = words.slice(0, MAX_SEARCH_WORDS);
    const phrase = bounded.join(" ");
    const rows = Math.min(Math.max(limit, 1), MAX_SEARCH_ROWS);

    // Ranked in the database over the whole book, then capped: see search_quran in the
    // migrations. Every row carries the segment's total, so the count costs nothing extra.
    const segment = (name: "verses" | "subtitles" | "footnotes") =>
      db.rpc("search_quran", {
        p_words: bounded,
        p_phrase: phrase,
        p_translation: t,
        p_segment: name,
        ...(chapter ? { p_only_chapter: chapter } : {}),
        p_max_rows: rows,
      });

    const [all, verses, subtitles, footnotes, documents] = await Promise.all([
      chapters(t),
      segment("verses"),
      segment("subtitles"),
      segment("footnotes"),
      chapter
        ? { data: [], error: null }
        : db.rpc("search_quran_documents", {
            p_words: bounded,
            p_phrase: phrase,
            p_max_rows: rows,
          }),
    ]);
    for (const [name, r] of [
      ["verses", verses],
      ["subtitles", subtitles],
      ["footnotes", footnotes],
      ["documents", documents],
    ] as const) {
      if (r.error) throw fail(`search ${name}`, r.error);
    }
    const titles = new Map(all.map((c) => [c.number, c.title]));
    const toSegment = (r: { data: Returns<"search_quran"> | null }): SearchSegment => {
      const rows = r.data ?? [];
      const items = rows.map((row) => ({
        key: formatKey(row.chapter_number, row.verse_number),
        chapter: row.chapter_number,
        verse: row.verse_number,
        text: plainText(stripSentinels(row.body)),
        chapterTitle: titles.get(row.chapter_number) ?? formatKey(row.chapter_number, 0),
        score: row.score,
      }));
      return { items, total: rows[0]?.total ?? 0 };
    };
    const matchingChapters = chapter ? [] : chaptersNamed(all, phrase);
    return {
      query,
      chapters: matchingChapters,
      verses: toSegment(verses),
      subtitles: toSegment(subtitles),
      footnotes: toSegment(footnotes),
      documents: {
        items: (documents.data ?? []).map((row) => ({
          document: row.document,
          number: row.appendix_number ?? 0,
          title: withoutReference(row.title),
          block: row.block,
          page: row.page,
          text: row.body,
          score: row.score,
        })),
        total: documents.data?.[0]?.total ?? 0,
      },
    };
  }

  /**
   * Places to begin, chosen on a schedule by the suggest edge function. Empty until its
   * first run; callers fall back to their own list. The verse for `date` (quran_days), when the
   * nightly worker has written it, is the today card, with its theme as the note: the verse that
   * day's notification sends. `date` is a `YYYY-MM-DD` day in the reader's zone, as notify reads
   * the city's; without one it is today in UTC, which runs a day ahead in the Americas' evening.
   * A failed read of the day keeps the shelves' own.
   */
  async function suggestions(
    date: string = new Date().toISOString().slice(0, 10),
  ): Promise<Suggestion[]> {
    const [shelves, today] = await Promise.all([
      db
        .from("quran_suggestions")
        .select(
          "slot, section, kind, title, note, chapter_number, verse_number, appendix_number, query, generated_at, library_topics(slug)",
        )
        .order("position"),
      db.from("quran_days").select("theme, verse_id, written_at").eq("date", date).maybeSingle(),
    ]);
    const { data, error } = shelves;
    if (error) throw fail("suggestions", error);
    const day = today.error
      ? null
      : (today.data as Pick<Row<"quran_days">, "theme" | "verse_id" | "written_at"> | null);
    type Shelved = Row<"quran_suggestions"> & { library_topics: { slug: string } | null };
    const cards: Suggestion[] = (data as Shelved[]).map((r) => ({
      slot: r.slot,
      section: r.section as Suggestion["section"],
      kind: r.kind as Suggestion["kind"],
      title: r.title,
      note: r.note,
      chapter: r.chapter_number,
      verse: r.verse_number,
      appendix: r.appendix_number,
      query: r.query,
      topic: r.library_topics?.slug ?? null,
      generatedAt: r.generated_at,
    }));
    if (!day) return cards;
    const [chapter, verse] = day.verse_id.split(":").map(Number);
    const card: Suggestion = {
      slot: "today",
      section: "today",
      kind: "verse",
      title: "Verse of the day",
      note: day.theme,
      chapter: chapter ?? null,
      verse: verse ?? null,
      appendix: null,
      query: null,
      topic: null,
      generatedAt: day.written_at,
    };
    const shelf = cards.find((c) => c.section === "today" && c.kind === "verse");
    if (!shelf) return [card, ...cards];
    return cards.map((c) => (c === shelf ? { ...card, title: shelf.title } : c));
  }

  /**
   * The account at the top of a page, written by the ai function: a figure's or a theme's (null
   * until the first visit has asked for it), a sura's by its number, a document's by its key.
   */
  async function accountOverview(
    kind: AccountKind,
    name: string,
  ): Promise<{ text: string; sources: unknown[] } | null> {
    const { data, error } = await db
      .from("quran_overviews")
      .select("text, sources")
      .eq("kind", kind)
      .eq("name", name)
      .maybeSingle();
    if (error) throw fail("account overview", error);
    if (!data) return null;
    // The column is JSON the ai function wrote; a row is trusted only as far as its shape.
    const sources: unknown[] = Array.isArray(data.sources)
      ? data.sources.filter(
          (s) =>
            !!s &&
            typeof s === "object" &&
            !Array.isArray(s) &&
            typeof (s as { kind?: unknown }).kind === "string",
        )
      : [];
    return { text: data.text, sources };
  }

  async function appendices(): Promise<Array<{ number: number; title: string; preview: string }>> {
    const { data, error } = await db
      .from("quran_documents")
      .select("appendix_number, title, preview")
      .not("appendix_number", "is", null)
      .order("appendix_number");
    if (error) throw fail("appendices", error);
    return data.map((a) => ({
      number: a.appendix_number ?? 0,
      title: withoutReference(a.title),
      preview: stripSentinels(a.preview ?? ""),
    }));
  }

  /**
   * The introduction and every appendix in the book's order, each with its opening words, for
   * a shelf of their cards: the introduction has no number. A document with no stored preview
   * (the introduction keeps none) opens on its first paragraph instead.
   */
  async function documents(): Promise<
    Array<{ key: string; number: number | undefined; title: string; preview: string }>
  > {
    const { data, error } = await db
      .from("quran_documents")
      .select("key, appendix_number, title, preview")
      .order("position");
    if (error) throw fail("documents", error);
    const bare = data.filter((d) => !d.preview).map((d) => d.key);
    const opening = new Map<string, string>();
    if (bare.length) {
      const { data: blocks, error: blocksError } = await db
        .from("quran_document_blocks")
        .select("document, plain")
        .in("document", bare)
        .eq("kind", "paragraph")
        .order("position")
        // A few paragraphs a document is plenty to find each one's first.
        .limit(bare.length * 4);
      if (blocksError) throw fail("documents' openings", blocksError);
      for (const b of blocks) {
        if (b.plain && !opening.has(b.document)) opening.set(b.document, b.plain);
      }
    }
    return data.map((d) => ({
      key: d.key,
      number: d.appendix_number ?? undefined,
      title: withoutReference(d.title),
      preview: stripSentinels(d.preview || opening.get(d.key) || ""),
    }));
  }

  /**
   * A document's blocks in order, a page at a time: the API cuts every read to its row cap
   * without saying so, and a `.limit()` past the cap does not raise it. The count says when the
   * last page is in, whatever the cap is.
   */
  async function documentBlocks(key: string) {
    const out: Array<Pick<Row<"quran_document_blocks">, "position" | "page" | "kind" | "content">> =
      [];
    for (;;) {
      const { data, error, count } = await db
        .from("quran_document_blocks")
        .select("position, page, kind, content", { count: "exact" })
        .eq("document", key)
        .order("position")
        .range(out.length, out.length + BLOCKS_PAGE - 1);
      if (error) throw fail(`document blocks ${key}`, error);
      out.push(...data);
      if (!data.length || out.length >= (count ?? 0)) return out;
    }
  }

  /** The introduction ("introduction") or an appendix ("appendix-N"), block by block; null if none. */
  async function document(key: string): Promise<BookDocument | null> {
    const [doc, blocks] = await Promise.all([
      db.from("quran_documents").select("*").eq("key", key).maybeSingle(),
      documentBlocks(key),
    ]);
    if (doc.error) throw fail("document", doc.error);
    const d = doc.data as Row<"quran_documents"> | null;
    if (!d) return null;
    return {
      key: d.key,
      appendix: d.appendix_number,
      title: withoutReference(d.title),
      firstPage: d.first_page,
      lastPage: d.last_page,
      pdf: d.source_pdf,
      blocks: blocks.map(
        (b) =>
          ({
            kind: b.kind,
            page: b.page,
            position: b.position,
            ...(b.content as object),
          }) as Block & { page: string; position: number },
      ),
    };
  }

  /** The notes on these verses (keys like "2:255"), in the order asked; a verse without one is left out. */
  async function verseNotes(keys: string[]): Promise<VerseNote[]> {
    const reads = await Promise.all(
      keyChunks(keys).map((chunk) =>
        db
          .from("quran_verse_notes")
          .select("verse_id, gist, related, topics")
          .in("verse_id", chunk),
      ),
    );
    const failed = reads.find((r) => r.error);
    if (failed?.error) throw fail("verse notes", failed.error);
    const byKey = new Map(
      reads
        .flatMap((r) => r.data ?? [])
        .map((r) => [
          r.verse_id,
          { key: r.verse_id, gist: r.gist, related: r.related, topics: r.topics },
        ]),
    );
    return keys.flatMap((k) => {
      const note = byKey.get(k);
      return note ? [note] : [];
    });
  }

  /**
   * Single verses by key ("2:255"), in the order asked, each with its text in one translation and
   * no footnote mark: a list of verses from anywhere in the book, such as a reader's bookmarks. A
   * key the book lacks is left out.
   */
  async function verseTexts(
    keys: string[],
    t: Translation = DEFAULT_TRANSLATION,
  ): Promise<Array<{ key: string; chapter: number; verse: number; text: string }>> {
    const reads = await Promise.all(
      keyChunks(keys).map((chunk) =>
        db
          .from("quran_verses")
          .select(`verse_id, chapter_number, verse_number, ${t}`)
          .in("verse_id", chunk),
      ),
    );
    const failed = reads.find((r) => r.error);
    if (failed?.error) throw fail("verse texts", failed.error);
    const rows = reads.flatMap((r) => records(r.data));
    const byKey = new Map(rows.map((r) => [String(r.verse_id), r]));
    return keys.flatMap((k) => {
      const r = byKey.get(k);
      return r
        ? [
            {
              key: k,
              chapter: Number(r.chapter_number),
              verse: Number(r.verse_number),
              text: plainText(String(r[t] ?? "")),
            },
          ]
        : [];
    });
  }

  /** A picture a document shows, as its bytes and type; null if there is none by that id. */
  async function figure(id: string): Promise<{ mime: string; bytes: Uint8Array } | null> {
    if (!/^[0-9a-f]{12}$/.test(id)) return null;
    const { data, error } = await db
      .from("quran_document_figures")
      .select("mime, data")
      .eq("id", id)
      .maybeSingle();
    if (error) throw fail("figure", error);
    if (!data) return null;
    const hex = String((data as { data: string }).data).replace(/^\\x/, "");
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i++)
      bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    return { mime: (data as { mime: string }).mime, bytes };
  }

  return {
    chapters,
    chapter,
    reading,
    verses,
    words,
    root,
    rootVerses,
    search,
    suggestions,
    accountOverview,
    verseNotes,
    verseTexts,
    appendices,
    documents,
    document,
    figure,
  };
}

export type Quran = ReturnType<typeof createQuran>;
