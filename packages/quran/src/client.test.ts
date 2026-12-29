import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { WsClient } from "@ws/db";
import { createQuran } from "./client.ts";

type Rows = Array<Record<string, unknown>>;

/**
 * A stand-in for the client: the filters the reads use, applied to rows in memory, and the API's
 * row cap applied to every answer as PostgREST applies it, whatever the read asked for.
 */
function fakeDb(
  tables: Record<string, Rows>,
  { cap = 1000, rpc = {} }: { cap?: number; rpc?: Record<string, (args: unknown) => Rows> } = {},
) {
  const requests: string[] = [];
  /** The length of each `.in()` list, in the order asked. */
  const ins: number[] = [];
  const from = (table: string) => {
    let rows = [...(tables[table] ?? [])];
    let counted = false;
    let window: [number, number] | null = null;
    let limit: number | null = null;
    const answer = () => {
      let data = window ? rows.slice(window[0], window[1] + 1) : rows;
      if (limit !== null) data = data.slice(0, limit);
      return { data: data.slice(0, cap), error: null, count: counted ? rows.length : null };
    };
    const q = {
      select(_columns: string, options?: { count?: string }) {
        counted = options?.count === "exact";
        requests.push(table);
        return q;
      },
      eq(column: string, value: unknown) {
        rows = rows.filter((r) => r[column] === value);
        return q;
      },
      in(column: string, values: unknown[]) {
        ins.push(values.length);
        rows = rows.filter((r) => values.includes(r[column]));
        return q;
      },
      gte(column: string, value: number) {
        rows = rows.filter((r) => Number(r[column]) >= value);
        return q;
      },
      lte(column: string, value: number) {
        rows = rows.filter((r) => Number(r[column]) <= value);
        return q;
      },
      not(column: string) {
        rows = rows.filter((r) => r[column] !== null && r[column] !== undefined);
        return q;
      },
      order(column: string, options?: { ascending?: boolean }) {
        const sign = options?.ascending === false ? -1 : 1;
        rows.sort(
          (a, b) =>
            sign * String(a[column]).localeCompare(String(b[column]), "en", { numeric: true }),
        );
        return q;
      },
      range(start: number, end: number) {
        window = [start, end];
        return q;
      },
      limit(n: number) {
        limit = n;
        return q;
      },
      maybeSingle: () => Promise.resolve({ data: answer().data[0] ?? null, error: null }),
      // biome-ignore lint/suspicious/noThenProperty: the client's query builder is awaited as a thenable
      then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
        Promise.resolve(answer()).then(resolve, reject),
    };
    return q;
  };
  const db = {
    from,
    rpc: (name: string, args: unknown) =>
      Promise.resolve({ data: rpc[name]?.(args) ?? [], error: null }),
  } as unknown as WsClient;
  return { db, requests, ins };
}

const chapterRow = (n: number, verses: number) => ({
  chapter_number: n,
  title_english: `Sura ${n}`,
  title_arabic: "",
  title_transliterated: `S${n}`,
  verse_count: verses,
  revelation_order: n,
});

const verseRow = (chapter: number, verse: number, english: string) => ({
  verse_id: `${chapter}:${verse}`,
  chapter_number: chapter,
  verse_number: verse,
  verse_index: verse,
  arabic: "",
  transliterated: "",
  english,
  french: english.replace("God", "Dieu"),
});

const noteRow = (chapter: number, verse: number, english: string) => ({
  verse_id: `${chapter}:${verse}`,
  chapter_number: chapter,
  verse_number: verse,
  english,
  french: english.replace("God", "Dieu"),
});

/** Sura 45 around the note stored on verse 6 that speaks to verses 6 and 7, as the book has it. */
const sura45 = () =>
  fakeDb({
    quran_chapters: [chapterRow(45, 37)],
    quran_verses: [
      verseRow(45, 5, "The alternation of the night and the day."),
      verseRow(45, 6, "These are God's revelations.± In which Hadith"),
      verseRow(45, 7, "Woe to every fabricator, guilty.±"),
      verseRow(45, 8, "Who hears God's revelations recited."),
    ],
    quran_footnotes: [noteRow(45, 6, '±45:6-7 God condemns "Hadith" by name.')],
    quran_subtitles: [],
  });

describe("createQuran", () => {
  test("a method works passed or destructured, off its object", async () => {
    const { db } = sura45();
    const { reading, chapter } = createQuran(db);
    const found = await reading(45);
    assert.equal(found?.chapter.number, 45);
    assert.equal(found?.verses.length, 4);
    const found45 = await Promise.all([45, 115].map((n) => chapter(n)));
    assert.deepEqual(
      found45.map((c) => c?.number ?? null),
      [45, null],
    );
  });
});

describe("footnotes", () => {
  test("a whole sura shows a note once, under the verse it is stored with", async () => {
    const { db } = sura45();
    const found = await createQuran(db).reading(45);
    const notes = Object.fromEntries(found?.verses.map((v) => [v.verse, v.footnotes]) ?? []);
    assert.deepEqual(notes[6], ['God condemns "Hadith" by name.']);
    assert.deepEqual(notes[7], []);
  });

  test("a verse read alone has the note on several verses its mark points to", async () => {
    const { db } = sura45();
    const [v] = await createQuran(db).verses({ chapter: 45, verse: 7 });
    assert.equal(v?.key, "45:7");
    assert.deepEqual(v?.footnotes, ['God condemns "Hadith" by name.']);
  });

  test("the note follows the translation and is found by its English head", async () => {
    const { db } = sura45();
    const [v] = await createQuran(db).verses({ chapter: 45, verse: 7 }, "french");
    assert.deepEqual(v?.footnotes, ['Dieu condemns "Hadith" by name.']);
  });

  test("a verse with no mark, or outside the note, has no note", async () => {
    const { db } = sura45();
    const quran = createQuran(db);
    const [eight] = await quran.verses({ chapter: 45, verse: 8 });
    const [five] = await quran.verses({ chapter: 45, verse: 5 });
    assert.deepEqual(eight?.footnotes, []);
    assert.deepEqual(five?.footnotes, []);
  });

  test("a range shows the note once, under its first marked verse", async () => {
    const { db } = sura45();
    const verses = await createQuran(db).verses({ chapter: 45, from: 6, to: 7 });
    assert.deepEqual(
      verses.map((v) => v.footnotes.length),
      [1, 0],
    );
  });

  test("the text keeps its mark and the plain text drops it", async () => {
    const { db } = sura45();
    const [v] = await createQuran(db).verses({ chapter: 45, verse: 7 });
    assert.equal(v?.text, "Woe to every fabricator, guilty.±");
    assert.equal(v?.plain, "Woe to every fabricator, guilty.");
  });
});

describe("document", () => {
  const blocks = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      document: "appendix-1",
      position: i,
      page: "1",
      kind: "paragraph",
      content: { runs: [{ t: `Block ${i}` }] },
    }));
  const documents = [
    {
      key: "appendix-1",
      appendix_number: 1,
      title: "One of the Great Miracles [74:35]",
      first_page: "1",
      last_page: "9",
      source_pdf: "a1.pdf",
    },
  ];

  test("reads every block past the API's row cap, in order", async () => {
    const { db, requests } = fakeDb(
      { quran_documents: documents, quran_document_blocks: blocks(2500) },
      { cap: 1000 },
    );
    const doc = await createQuran(db).document("appendix-1");
    assert.equal(doc?.blocks.length, 2500);
    assert.deepEqual(
      doc?.blocks.slice(998, 1002).map((b) => b.position),
      [998, 999, 1000, 1001],
    );
    assert.equal(requests.filter((r) => r === "quran_document_blocks").length, 3);
  });

  test("pages under a cap lower than the one it asks for", async () => {
    const { db } = fakeDb(
      { quran_documents: documents, quran_document_blocks: blocks(700) },
      { cap: 300 },
    );
    const doc = await createQuran(db).document("appendix-1");
    assert.equal(doc?.blocks.length, 700);
  });

  test("a short document is one read, and its title drops the verse it cites", async () => {
    const { db, requests } = fakeDb({
      quran_documents: documents,
      quran_document_blocks: blocks(3),
    });
    const doc = await createQuran(db).document("appendix-1");
    assert.equal(doc?.title, "One of the Great Miracles");
    assert.deepEqual(doc?.blocks[2], {
      kind: "paragraph",
      page: "1",
      position: 2,
      runs: [{ t: "Block 2" }],
    });
    assert.equal(requests.filter((r) => r === "quran_document_blocks").length, 1);
  });

  test("a document that is not there is null", async () => {
    const { db } = fakeDb({ quran_documents: documents, quran_document_blocks: [] });
    assert.equal(await createQuran(db).document("appendix-99"), null);
  });
});

describe("figure", () => {
  test("decodes the bytea hex the API returns", async () => {
    const { db } = fakeDb({
      quran_document_figures: [{ id: "0123456789ab", mime: "image/png", data: "\\x89504e47" }],
    });
    const found = await createQuran(db).figure("0123456789ab");
    assert.equal(found?.mime, "image/png");
    assert.deepEqual([...(found?.bytes ?? [])], [0x89, 0x50, 0x4e, 0x47]);
    assert.equal(await createQuran(db).figure("not-an-id"), null);
  });
});

describe("search", () => {
  const hit = (chapter: number, verse: number, body: string, total: number) => ({
    chapter_number: chapter,
    verse_number: verse,
    body,
    score: 1,
    total,
  });
  const searchDb = () =>
    fakeDb(
      { quran_chapters: [chapterRow(2, 286), chapterRow(45, 37)] },
      {
        rpc: {
          search_quran: (args) =>
            (args as { p_segment: string }).p_segment === "footnotes"
              ? [hit(45, 6, "±45:6-7 God condemns Hadith±", 3)]
              : [],
          search_quran_documents: () => [],
        },
      },
    );

  test("sends the words as they were typed, for the database to fold", async () => {
    const sent: Array<{ p_words: string[]; p_phrase: string }> = [];
    const { db } = fakeDb(
      { quran_chapters: [chapterRow(2, 286)] },
      {
        rpc: {
          search_quran: (args) => {
            sent.push(args as { p_words: string[]; p_phrase: string });
            return [];
          },
          search_quran_documents: () => [],
        },
      },
    );
    await createQuran(db).search("  İbrahim  ve İsa ", "turkish");
    // Lowercased first, İ is an i with a combining dot, which search_fold leaves alone.
    assert.ok(sent.length > 0);
    for (const args of sent) {
      assert.deepEqual(args.p_words, ["İbrahim", "ve", "İsa"]);
      assert.equal(args.p_phrase, "İbrahim ve İsa");
    }
  });

  test("asks nothing for a query under two characters", async () => {
    const { db, requests } = searchDb();
    const result = await createQuran(db).search(" a ");
    assert.equal(result.verses.total, 0);
    assert.equal(requests.length, 0);
  });

  test("shapes a hit: key, sura title, sentinels gone, the segment's total", async () => {
    const { db } = searchDb();
    const { footnotes, chapters } = await createQuran(db).search("Hadith");
    assert.deepEqual(footnotes.items[0], {
      key: "45:6",
      chapter: 45,
      verse: 6,
      text: "God condemns Hadith",
      chapterTitle: "Sura 45",
      score: 1,
    });
    assert.equal(footnotes.total, 3);
    assert.deepEqual(chapters, []);
  });

  test("matches a sura by name", async () => {
    const { db } = searchDb();
    const { chapters } = await createQuran(db).search("s45");
    assert.deepEqual(
      chapters.map((c) => c.number),
      [45],
    );
  });
});

describe("verse lists", () => {
  test("a long list is read 200 keys at a time, in the order asked", async () => {
    const keys = Array.from({ length: 450 }, (_, i) => `2:${i + 1}`);
    const { db, ins } = fakeDb({
      quran_verses: keys.map((k, i) => verseRow(2, i + 1, `Verse ${k}`)),
    });
    const found = await createQuran(db).verseTexts([...keys].reverse());
    assert.deepEqual(ins, [200, 200, 50]);
    assert.equal(found.length, 450);
    assert.equal(found[0]?.key, "2:450");
    assert.equal(found.at(-1)?.text, "Verse 2:1");
  });

  test("a repeated key is asked for once", async () => {
    const { db, ins } = fakeDb({
      quran_verse_notes: [{ verse_id: "2:255", gist: "Throne", related: [], topics: [] }],
    });
    const found = await createQuran(db).verseNotes(["2:255", "2:255", "9:9"]);
    assert.deepEqual(ins, [2]);
    assert.deepEqual(
      found.map((n) => n.key),
      ["2:255", "2:255"],
    );
  });

  test("an empty list reads nothing", async () => {
    const { db, requests } = fakeDb({});
    assert.deepEqual(await createQuran(db).verseTexts([]), []);
    assert.deepEqual(requests, []);
  });
});

describe("suggestions", () => {
  const shelf = {
    slot: "today",
    section: "today",
    kind: "verse",
    title: "Verse of the day",
    note: "",
    chapter_number: 2,
    verse_number: 3,
    appendix_number: null,
    query: null,
    topic_id: null,
    library_topics: null,
    generated_at: "2026-10-12T00:00:00Z",
    position: 0,
  };

  test("a theme's card carries the slug of the topic it opens", async () => {
    const theme = {
      ...shelf,
      slot: "theme-1",
      section: "themes",
      kind: "search",
      title: "The Hereafter",
      query: "2:4, 3:185",
      topic_id: "t",
      library_topics: { slug: "the-hereafter" },
      position: 1,
    };
    const { db } = fakeDb({ quran_suggestions: [shelf, theme], quran_days: [] });
    const cards = await createQuran(db).suggestions("2026-10-12");
    assert.equal(cards.find((c) => c.slot === "theme-1")?.topic, "the-hereafter");
    assert.equal(cards.find((c) => c.slot === "today")?.topic, null);
  });

  test("the day's verse is the today card, with its theme", async () => {
    const { db } = fakeDb({
      quran_suggestions: [shelf],
      quran_days: [
        { date: "2026-10-11", theme: "Yesterday", verse_id: "1:1", written_at: "x" },
        { date: "2026-10-12", theme: "Patience in hardship", verse_id: "2:153", written_at: "y" },
      ],
    });
    const [today] = await createQuran(db).suggestions("2026-10-12");
    assert.equal(today?.chapter, 2);
    assert.equal(today?.verse, 153);
    assert.equal(today?.note, "Patience in hardship");
  });

  test("the reader's own day decides the verse, not UTC's", async () => {
    const { db } = fakeDb({
      quran_suggestions: [shelf],
      quran_days: [
        { date: "2026-10-11", theme: "Yesterday", verse_id: "1:1", written_at: "x" },
        { date: "2026-10-12", theme: "Patience in hardship", verse_id: "2:153", written_at: "y" },
      ],
    });
    // Evening of October 11 in Chicago is already October 12 in UTC.
    const [today] = await createQuran(db).suggestions("2026-10-11");
    assert.equal(today?.note, "Yesterday");
  });

  test("a day not yet written keeps the shelves' card", async () => {
    const { db } = fakeDb({ quran_suggestions: [shelf], quran_days: [] });
    const [today] = await createQuran(db).suggestions("2026-10-12");
    assert.equal(today?.verse, 3);
  });
});
