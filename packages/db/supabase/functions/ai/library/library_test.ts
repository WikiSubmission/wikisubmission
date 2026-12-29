// The library's pure parts: cutting text into passages, reading captions and file names, and
// checking an answer's citations against the passages it was given; and, against a mocked
// database, the indexer's admission and imports.
import { assertEquals } from "@std/assert";
import { createClient } from "@supabase/supabase-js";
import { describe, readCitations } from "../citations.ts";
import { handle } from "../handler.ts";
import { beginRun } from "./admission.ts";
import { describeWork, keep } from "./describe.ts";
import { type IndexOptions, indexLibrary as indexCatalog } from "./indexer.ts";
import { importNewWorks, issueBegun } from "./new-works.ts";
import { type LibraryPassage, passageSource } from "./search.ts";
import { readBooks } from "./settings.ts";
import { READERS, type Reader, titleFromName } from "./sources.ts";
import {
  captions,
  decodeEntities,
  htmlBlocks,
  htmlParagraphs,
  MIN_SPEECH_WORDS,
  seconds,
  speechOf,
  speechWindows,
  stamp,
  WINDOW_WORDS,
  windows,
  words,
} from "./text.ts";

const indexLibrary = (db: Parameters<typeof indexCatalog>[0], options: IndexOptions) =>
  indexCatalog(db, {
    ...options,
    reader: ((db, source, signal) =>
      READERS[source.kind as keyof typeof READERS](db, source, signal)) as Reader,
  });

const sentence = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(" ");

Deno.test("a note about a verse the model was not shown never reaches the reader", () => {
  const { text } = readCitations(
    'He tests people "to bring out your true conviction" (2:? is not shown here, so I will rely on the newsletter\'s citation of its verse). Then (29:2).',
    [],
    () => 286,
  );
  assertEquals(text, 'He tests people "to bring out your true conviction". Then (29:2).');
});

Deno.test("windows hold about a window of words and overlap their neighbors", () => {
  const pieces = Array.from({ length: 60 }, (_, i) => ({ text: sentence(10), at: i * 6 }));
  const out = windows(pieces);
  assertEquals(out.length > 1, true);
  for (const w of out.slice(0, -1)) {
    assertEquals(words(w.text) >= WINDOW_WORDS, true);
  }
  // The second window starts before the first one ended.
  const firstEnd = (out[0]?.at ?? 0) + (words(out[0]?.text ?? "") / 10) * 6;
  assertEquals((out[1]?.at ?? 0) < firstEnd, true);
});

Deno.test("a paragraph far longer than a window is cut by words", () => {
  const out = windows([{ text: sentence(WINDOW_WORDS * 3) }]);
  assertEquals(out.length >= 2, true);
});

Deno.test("empty pieces are skipped", () => {
  assertEquals(windows([{ text: "" }, { text: "  " }]), []);
});

Deno.test("timestamps read and print both ways", () => {
  assertEquals(seconds("12:34"), 754);
  assertEquals(seconds("1:02:03"), 3723);
  assertEquals(seconds("75:10"), 4510);
  assertEquals(seconds("soon"), null);
  assertEquals(stamp(754), "12:34");
  assertEquals(stamp(3723), "1:02:03");
});

Deno.test("reads the cues of an SRT and a WebVTT file", () => {
  const srt =
    "1\n00:00:01,000 --> 00:00:04,000\nIn the name of God\n\n2\n00:01:05,500 --> 00:01:08,000\n<i>Most Gracious</i>\n";
  assertEquals(captions(srt), [
    { text: "In the name of God", at: 1 },
    { text: "Most Gracious", at: 65 },
  ]);
  const vtt = "WEBVTT\n\n00:02.000 --> 00:05.000 align:start\nMost Merciful\n";
  assertEquals(captions(vtt), [{ text: "Most Merciful", at: 2 }]);
});

Deno.test("a file's name reads as its title", () => {
  assertEquals(titleFromName("sermons/the-computer-speaks_1985.md"), "The computer speaks 1985");
});

const passage = (over: Partial<LibraryPassage>): LibraryPassage => ({
  id: "p1",
  source: "recordings",
  kind: "recording",
  public: true,
  documentKey: "abc",
  title: "Sermon: Pray",
  url: "https://www.youtube.com/watch?v=abc",
  locator: "12:34",
  body: "text",
  meta: { url: "https://www.youtube.com/watch?v=abc&t=754s" },
  documentMeta: {},
  score: 1,
  ...over,
});

Deno.test("an answer's citations become its sources, and made-up ones are dropped", () => {
  const passages = [
    passage({}),
    passage({
      id: "p2",
      source: "files",
      kind: "file",
      public: false,
      title: "Private notes",
    }),
    passage({
      id: "p3",
      source: "appendices",
      kind: "appendix",
      documentMeta: { number: 15 },
    }),
  ];
  const { text, sources } = readCitations(
    "Pray five times a day (2:238) [1]. See the appendix [3, 9] and (200:1) and (2:999). Notes [2].",
    passages,
    (c) => (c === 2 ? 286 : 0),
  );
  assertEquals(
    text,
    "Pray five times a day (2:238)\u00b9. See the appendix\u00b2 and (200:1) and (2:999). Notes.",
  );
  assertEquals(sources, [
    { kind: "verse", label: "2:238", chapter: 2, verse: 238 },
    {
      kind: "excerpt",
      label: "Sermon: Pray",
      detail: "12:34",
      from: "recording",
      url: "https://www.youtube.com/watch?v=abc&t=754s",
      footnote: 1,
    },
    { kind: "appendix", label: "Appendix 15", number: 15, footnote: 2 },
  ]);
});

Deno.test("a passage's label says what it is and never tells the answer to credit it", () => {
  // Read on every passage, an instruction to credit a work outweighs the standing rule that a
  // sentence leads with its point, and the answer opens on the issue.
  const kinds: Array<Partial<LibraryPassage>> = [
    { source: "newsletters", kind: "newsletter", title: "Submitters Perspective, May 1988" },
    {
      source: "positions",
      kind: "positions",
      title: "Submitters Perspective, May 1988",
      documentMeta: { format: "newsletter" },
    },
    { source: "books", kind: "book", title: "Quran, Hadith and Islam" },
  ];
  for (const over of kinds) {
    const label = describe(passage({ url: null, meta: {}, locator: "Page 3", ...over }), 1);
    assertEquals(/\bcredit|\bname it\b|\bcite\b/i.test(label), false, label);
  }
  const issue = describe(passage({ url: null, meta: {}, locator: "Page 3", ...kinds[0] }), 2);
  assertEquals(issue.includes("not Dr. Khalifa's"), true);
});

Deno.test("a cited work is a footnote, one number for each source in the order it first appears", () => {
  const work = (over: Partial<LibraryPassage>) =>
    passage({ url: null, meta: {}, locator: "Page 3", ...over });
  const passages = [
    work({
      id: "n1",
      source: "newsletters",
      kind: "newsletter",
      title: "Submitters Perspective, February 1989",
      documentMeta: { library_work: "w1", slug: "sp-1989-02" },
    }),
    work({
      id: "b1",
      source: "books",
      kind: "book",
      title: "Quran, Hadith and Islam",
      documentMeta: { library_work: "w2", slug: "qhi", author: "Rashad Khalifa" },
    }),
    work({
      id: "n2",
      source: "newsletters",
      kind: "newsletter",
      public: false,
      title: "Submitters Perspective, March 1990",
      documentMeta: { library_work: "w3", slug: "sp-1990-03" },
    }),
  ];
  const { text, sources } = readCitations(
    "The Masjid belongs to God alone (72:18) [1].\nThe hadith are fabrications [2, 1]. Once more [1]. Private [3].",
    passages,
    () => 286,
  );
  assertEquals(
    text,
    "The Masjid belongs to God alone (72:18)\u00b9.\nThe hadith are fabrications\u00b2\u202f\u00b9. Once more\u00b9. Private.",
  );
  assertEquals(
    sources.map((s) => [s.label, s.footnote]),
    [
      ["72:18", undefined],
      ["Submitters Perspective, February 1989", 1],
      ["Quran, Hadith and Islam, Rashad Khalifa", 2],
    ],
  );
});

Deno.test("brackets side by side are one run of notes, a shared source numbered once", () => {
  const work = (id: string, slug: string) =>
    passage({
      id,
      url: null,
      meta: {},
      locator: "Page 3",
      source: "books",
      kind: "book",
      title: slug,
      documentMeta: { library_work: slug, slug },
    });
  const passages = [work("a1", "a"), work("b1", "b"), work("b2", "b")];
  const { text } = readCitations("Two works [1][2]. One work twice [2] [3].", passages, () => 286);
  assertEquals(text, "Two works\u00b9\u202f\u00b2. One work twice\u00b2.");
});

Deno.test("explicit notes and appendices use public passages, never a verse in their place", () => {
  const note = passage({
    kind: "quran",
    locator: "11:46",
    meta: { chapter: 11, verse: 46, footnote: true },
  });
  const appendix = passage({ kind: "appendix", documentMeta: { number: 15 }, meta: { block: 3 } });
  const given = [passage({ kind: "quran", meta: { chapter: 11, verse: 46 } }), note, appendix];
  const result = readCitations(
    "One [11:46 footnote, Appendix 15]. Two (footnote to 11:46). Three (11:46, footnote) [2]. Four [11:46n]. Five [Appendix 15].",
    given,
    () => 286,
  );
  assertEquals(result.text, "One¹\u202f². Two¹. Three¹. Four¹. Five².");
  assertEquals(result.sources, [
    { kind: "verse", label: "11:46", chapter: 11, verse: 46, note: true, footnote: 1 },
    { kind: "appendix", label: "Appendix 15", number: 15, block: 3, footnote: 2 },
  ]);
  assertEquals(
    readCitations(
      "Private [11:46 footnote]. Absent (footnote 12:9) [Appendix 1].",
      [{ ...note, public: false }],
      () => 286,
    ),
    { text: "Private. Absent.", sources: [] },
  );
  assertEquals(readCitations("Only the verse (11:46).", given, () => 286).sources, [
    { kind: "verse", label: "11:46", chapter: 11, verse: 46 },
  ]);
  const prose = "See [Appendix 15](/quran/appendix/15) (the footnote explains why).";
  assertEquals(readCitations(prose, given, () => 286).text, prose);
});

Deno.test("a newsletter is cited short, and a page is spelled one way", () => {
  const issue = (over: Partial<LibraryPassage>) =>
    passageSource(
      passage({
        source: "newsletters",
        kind: "newsletter",
        title: "Submitters Perspective, July 2012",
        url: null,
        meta: {},
        documentMeta: {
          library_work: "w1",
          slug: "sp-2012-07",
          author: "International Community of Submitters",
        },
        ...over,
      }),
    );
  const page = issue({ locator: "Page 2" });
  const position = issue({ kind: "positions", locator: "page 2" });
  for (const source of [page, position]) {
    assertEquals(source.label, "Submitters Perspective, July 2012, ICS");
    assertEquals("detail" in source && source.detail, "Page 2");
  }
});

Deno.test("a library search needs words", async () => {
  Deno.env.set("SUPABASE_URL", "http://db.test");
  Deno.env.set("SUPABASE_ANON_KEY", "anon");
  const res = await handle(
    new Request("http://ai.test/?task=library&q=%20", {
      headers: { authorization: "Bearer anon" },
    }),
  );
  assertEquals(res.status, 400);
});

Deno.test("a failure on a document already kept writes no hash back over it", async () => {
  const real = globalThis.fetch;
  const patches: Array<Record<string, unknown>> = [];
  const posts: Array<Record<string, unknown>> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    const url = req.url;
    if (url.includes("/rest/v1/ai_sources")) {
      return Response.json([{ id: "appendices", kind: "appendix", settings: {}, enabled: true }]);
    }
    if (url.includes("/rest/v1/ai_documents")) {
      if (req.method === "PATCH") {
        patches.push(await req.json());
        return Response.json([{ id: "doc-1" }]);
      }
      if (req.method === "POST") {
        posts.push(await req.json());
        return new Response(null, { status: 201 });
      }
      // Kept before, its hash on it; a rewrite that began cleared it, which the row holds.
      return Response.json([
        { id: "doc-1", key: "appendix-1", content_hash: "", meta: {}, last_error: null },
      ]);
    }
    if (url.includes("/rest/v1/quran_documents")) {
      return Response.json([{ key: "appendix-1", appendix_number: 1, title: "One God" }]);
    }
    if (url.includes("/rest/v1/quran_document_blocks")) {
      return Response.json({ message: "the blocks table is away" }, { status: 500 });
    }
    return new Response("unexpected", { status: 500 });
  }) as typeof fetch;
  try {
    const db = createClient("http://db.test", "service", { auth: { persistSession: false } });
    const result = await indexLibrary(db, {});
    assertEquals(result.documentsFailed, 1);
    assertEquals(posts.length, 0);
    assertEquals(patches.length, 1);
    assertEquals("content_hash" in (patches[0] ?? {}), false);
    assertEquals(String(patches[0]?.last_error).includes("the blocks table is away"), true);
  } finally {
    globalThis.fetch = real;
  }
});

Deno.test("a document whose passages cannot be read keeps the failure on its row", async () => {
  const real = globalThis.fetch;
  const writes: Array<Record<string, unknown>> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    const url = req.url;
    if (url.includes("/rest/v1/ai_sources")) {
      return Response.json([
        {
          id: "appendices",
          kind: "appendix",
          settings: {},
          enabled: true,
        },
      ]);
    }
    if (url.includes("/rest/v1/ai_documents")) {
      if (req.method === "POST") {
        writes.push(await req.json());
        return new Response(null, { status: 201 });
      }
      return Response.json([]);
    }
    if (url.includes("/rest/v1/quran_documents")) {
      return Response.json([
        {
          key: "appendix-1",
          appendix_number: 1,
          title: "One God",
        },
      ]);
    }
    if (url.includes("/rest/v1/quran_document_blocks")) {
      return Response.json(
        { message: "the blocks table is away" },
        {
          status: 500,
        },
      );
    }
    return new Response("unexpected", { status: 500 });
  }) as typeof fetch;
  try {
    const db = createClient("http://db.test", "service", {
      auth: { persistSession: false },
    });
    const result = await indexLibrary(db, {});
    assertEquals(result.failures.length, 1);
    assertEquals(result.failures[0]?.includes("the blocks table is away"), true);
    // A document that failed alone, which the run's row counts apart from a source that stopped.
    assertEquals(result.documentsFailed, 1);
    // The row exists with no hash, so the dashboard shows the failure and the next run tries again.
    assertEquals(writes.length, 1);
    assertEquals(writes[0]?.key, "appendix-1");
    assertEquals(writes[0]?.content_hash, "");
    assertEquals(String(writes[0]?.last_error).includes("the blocks table is away"), true);
    assertEquals(typeof writes[0]?.last_error_at, "string");
  } finally {
    globalThis.fetch = real;
  }
});

Deno.test("a book's settings entry needs every field and the CDN, and its excerpt credits its author", () => {
  const book = {
    key: "nineteen",
    title: "Nineteen",
    author: "Edip Yüksel",
    url: "https://cdn.wikisubmission.org/books/n.pdf",
  };
  const elsewhere = {
    ...book,
    key: "inside",
    url: "http://storage.railway.internal/n.pdf",
  };
  assertEquals(
    readBooks({
      books: [book, { key: "half", title: "Half" }, null, elsewhere],
    }).books,
    [book],
  );
  assertEquals(readBooks({ books: [book, { key: "half", title: "Half" }, elsewhere] }).refused, [
    "book 2 needs a key, title, author and url",
    "inside: http://storage.railway.internal/n.pdf is not an https address on cdn.wikisubmission.org",
  ]);
  assertEquals(readBooks({}).refused, ["settings.books is not a list"]);
  const passage = {
    id: "p1",
    source: "books",
    kind: "book",
    public: true,
    documentKey: "nineteen",
    title: "Nineteen",
    url: book.url,
    locator: "Page 12",
    body: "",
    meta: { page: 12, url: `${book.url}#page=12` },
    documentMeta: { author: "Edip Yüksel" },
    score: 1,
  } as LibraryPassage;
  assertEquals(passageSource(passage), {
    kind: "excerpt",
    label: "Nineteen, Edip Yüksel",
    detail: "Page 12",
    from: "book",
    url: `${book.url}#page=12`,
  });
});

Deno.test("a verse's footnote passage is cited as the verse's note", () => {
  const passage = (meta: Record<string, unknown>) =>
    ({
      id: "1",
      source: "quran",
      kind: "quran",
      public: true,
      documentKey: "2",
      title: "Sura 2, The Heifer",
      url: null,
      locator: "2:238",
      body: "",
      meta,
      documentMeta: {},
      score: 1,
    }) as LibraryPassage;
  assertEquals(passageSource(passage({ chapter: 2, verse: 238 })), {
    kind: "verse",
    label: "2:238",
    chapter: 2,
    verse: 238,
  });
  assertEquals(passageSource(passage({ chapter: 2, verse: 238, footnote: true })), {
    kind: "verse",
    label: "2:238",
    chapter: 2,
    verse: 238,
    note: true,
  });
});

Deno.test("a verse and its numbered explanation keep separate sources", () => {
  const note = {
    id: "1",
    source: "quran",
    kind: "quran",
    public: true,
    documentKey: "37",
    title: "Sura 37, The Arrangers",
    url: null,
    locator: "37:16",
    body: "",
    meta: { chapter: 37, verse: 16, footnote: true },
    documentMeta: {},
    score: 1,
  } as LibraryPassage;
  const { text, sources } = readCitations(
    "Do we get resurrected? (37:16) [1]. The reply follows [1].",
    [note],
    () => 182,
  );
  assertEquals(text, "Do we get resurrected? (37:16)\u00b9. The reply follows\u00b9.");
  assertEquals(sources, [
    { kind: "verse", label: "37:16", chapter: 37, verse: 16 },
    { kind: "verse", label: "37:16", chapter: 37, verse: 16, note: true, footnote: 1 },
  ]);
});

Deno.test("a transcript keeps its speech: no tags, no stuck loops, and 2 * 19 * 3 untouched", () => {
  assertEquals(speechOf("[Music] God is one [laughter]"), "God is one");
  assertEquals(speechOf("thank you thank you thank you thank you so much"), "thank you so much");
  assertEquals(speechOf("very very good"), "very very good");
  assertEquals(speechOf("2 * 19 * 3 is 114"), "2 * 19 * 3 is 114");
});

Deno.test("speech windows drop noise, keep their times, and score what they span", () => {
  const talk = (n: number, at: number) => ({
    text: sentence(n).replace(/w/g, `t${at}w`),
    at,
  });
  const clean = speechWindows(Array.from({ length: 20 }, (_, i) => talk(12, i * 5)));
  assertEquals(clean.length > 0, true);
  assertEquals(
    clean.every((w) => w.quality === 1),
    true,
  );
  assertEquals(clean[0]?.at, 0);
  // A stretch that is half music: the window over it scores about half.
  const mixed = Array.from({ length: 40 }, (_, i) =>
    i % 2 ? { text: "[Music]", at: i * 5 } : talk(12, i * 5),
  );
  const scored = speechWindows(mixed);
  assertEquals(
    scored.every((w) => w.quality > 0.3 && w.quality < 0.7),
    true,
  );
  // Nothing but music and repeats leaves nothing.
  const noise = Array.from({ length: 30 }, (_, i) => ({
    text: i % 3 ? "[Singing]" : "okay",
    at: i,
  }));
  assertEquals(speechWindows(noise), []);
  assertEquals(MIN_SPEECH_WORDS > 0, true);
});

Deno.test("an article's HTML reads as paragraphs with its characters decoded", () => {
  assertEquals(decodeEntities("God&#8217;s &amp; &#x201C;one&#x201D; &nbsp;"), "God’s & “one”  ");
  // A reference no text column can hold is left as written rather than thrown on.
  assertEquals(decodeEntities("&#99999999; &#0; &#xD800;"), "&#99999999; &#0; &#xD800;");
  const html =
    "<h2>Title</h2><p>First <em>line</em><br>goes on.</p><figure><img></figure><script>x()</script><ul><li>One</li><li>Two</li></ul>";
  assertEquals(
    htmlParagraphs(html).map((p) => p.text.trim()),
    ["Title", "First line\ngoes on.", "One", "Two"],
  );
  // A mark inside a line leaves no gap before the punctuation that follows it.
  assertEquals(
    htmlParagraphs(
      '<p>the <em>contempt</em>. <a href="/x">Letter 10.96</a>, and <i>contumacia</i>\u2014obstinacy</p>',
    ).map((p) => p.text.trim()),
    ["the contempt. Letter 10.96, and contumacia\u2014obstinacy"],
  );
});

Deno.test("an article's pieces keep their shapes and split as the paragraphs do", () => {
  const html =
    '<h2 class="x">Title</h2><p>First <em>line</em><br>goes on.</p><blockquote><p>Said</p><p>twice</p></blockquote><ol><li>One</li><li>Two</li></ol><ul><li>Three</li></ul><p>Last</p>';
  const blocks = htmlBlocks(html);
  // The same words at the same positions as the paragraphs, so a citation's position holds.
  assertEquals(
    blocks.map((b) => b.text),
    htmlParagraphs(html).map((p) => p.text.trim()),
  );
  assertEquals(
    blocks.map((b) => [b.shape, b.level ?? null, b.ordered ?? null]),
    [
      ["heading", 2, null],
      ["paragraph", null, null],
      ["quote", null, null],
      ["quote", null, null],
      ["item", null, true],
      ["item", null, true],
      ["item", null, false],
      ["paragraph", null, null],
    ],
  );
  assertEquals(
    htmlBlocks("<p>Plain</p>").map((b) => [b.shape, b.level ?? null, b.ordered ?? null]),
    [["paragraph", null, null]],
  );
  assertEquals(
    htmlBlocks("<ul><li>Lone</li></ul>").map((b) => b.ordered),
    [false],
  );
});

/**
 * A blog of one post behind a played network, with whatever the database already holds of it.
 * Every write is kept, so a test can say what a run wrote and in what order.
 */
function blogRun(state: { link: string; documents: unknown[]; passages: unknown[] }) {
  Deno.env.set("OPENAI_API_KEY", "openai");
  const real = globalThis.fetch;
  const writes: Array<{ method: string; table: string; url: string; body: unknown }> = [];
  let embeddings = 0;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    const url = req.url;
    const table = url.match(/\/rest\/v1\/([a-z_]+)/)?.[1] ?? "";
    if (url.startsWith("https://api.openai.com/")) {
      const n = ((await req.json()) as { input: string[] }).input.length;
      embeddings += n;
      return Response.json({
        data: Array.from({ length: n }, (_, index) => ({ index, embedding: [0.1, 0.2] })),
      });
    }
    if (url.includes("public-api.wordpress.com")) {
      if (url.includes("/rest/v1.1/")) {
        return Response.json({
          posts: [{ ID: 7, author: { name: "A blog author" } }],
        });
      }
      if (url.includes("include=")) {
        return Response.json([
          {
            id: 7,
            content: {
              rendered: "<p>God is one, and He alone is worshiped.</p>",
            },
          },
        ]);
      }
      return Response.json([
        {
          id: 7,
          date: "2026-01-02T00:00:00",
          modified: "2026-01-03T00:00:00",
          link: state.link,
          title: { rendered: "One God" },
        },
      ]);
    }
    if (table === "ai_sources") {
      return Response.json([
        {
          id: "qurantalk",
          kind: "post",
          settings: { site: "x.wordpress.com", name: "Quran Talk" },
          enabled: true,
        },
      ]);
    }
    if (req.method === "GET") {
      if (table === "ai_documents") return Response.json(state.documents);
      if (table === "ai_passages") return Response.json(state.passages);
    }
    writes.push({
      method: req.method,
      table,
      url: decodeURIComponent(url),
      body: req.method === "DELETE" ? null : await req.json(),
    });
    if (table === "ai_documents" && req.method === "POST") {
      return Response.json([{ id: 41 }], { status: 201 });
    }
    return new Response(null, { status: 204 });
  }) as typeof fetch;
  return {
    writes,
    embedded: () => embeddings,
    restore: () => {
      globalThis.fetch = real;
    },
  };
}

Deno.test("a document's version marks are written with its passages, never before them", async () => {
  const run = blogRun({
    link: "https://x.test/one-god",
    documents: [],
    passages: [],
  });
  try {
    const db = createClient("http://db.test", "service", {
      auth: { persistSession: false },
    });
    const result = await indexLibrary(db, {});
    assertEquals(result.failures, []);
    assertEquals(result.passagesEmbedded, 1);
    const docs = run.writes.filter((w) => w.table === "ai_documents");
    // The row first, bare of any mark a later run would trust.
    const first = docs[0]?.body as {
      meta: Record<string, unknown>;
      content_hash: string;
    };
    assertEquals(docs[0]?.method, "POST");
    assertEquals(first.content_hash, "");
    assertEquals(first.meta.fingerprint, undefined);
    assertEquals(first.meta.embedding_model, undefined);
    // The marks last, once the passages are in.
    const last = docs.at(-1)?.body as {
      meta: Record<string, unknown>;
      content_hash: string;
    };
    assertEquals(docs.at(-1)?.method, "PATCH");
    assertEquals(
      last.meta.fingerprint,
      "Quran Talk|A blog author|https://x.test/one-god|2026-01-03T00:00:00",
    );
    assertEquals(last.meta.embedding_model, "text-embedding-3-small");
    assertEquals(last.content_hash.length, 64);
    const written = run.writes.findIndex((w) => w.table === "ai_passages" && w.method === "POST");
    assertEquals(written >= 0, true);
    assertEquals(
      written < run.writes.lastIndexOf(docs.at(-1) as (typeof run.writes)[number]),
      true,
    );
  } finally {
    run.restore();
  }
});

Deno.test("a corrected link rewrites the passage and the document without buying a vector", async () => {
  // A first run, whose writes are what the database then holds.
  const first = blogRun({
    link: "https://x.test/one-god",
    documents: [],
    passages: [],
  });
  const db = createClient("http://db.test", "service", {
    auth: { persistSession: false },
  });
  let stored: {
    document: Record<string, unknown>;
    passage: Record<string, unknown>;
  };
  try {
    await indexLibrary(db, {});
    const doc = first.writes.filter((w) => w.table === "ai_documents").at(-1)?.body as Record<
      string,
      unknown
    >;
    const passage = first.writes.find((w) => w.table === "ai_passages" && w.method === "POST")
      ?.body as Record<string, unknown>[];
    stored = {
      document: { id: 41, key: "7", ...doc, last_error: null },
      passage: { ...passage[0], embedding: undefined },
    };
  } finally {
    first.restore();
  }
  // The post moves: its link is in the document's address and every passage's meta, and nothing
  // the embedding model was told has changed.
  const second = blogRun({
    link: "https://x.test/one-god-moved",
    documents: [stored.document],
    passages: [stored.passage],
  });
  try {
    const result = await indexLibrary(db, {});
    assertEquals(result.failures, []);
    assertEquals(result.documentsChanged, 1);
    assertEquals(result.passagesEmbedded, 0);
    assertEquals(second.embedded(), 0);
    const rows = second.writes.find((w) => w.table === "ai_passages" && w.method === "POST")
      ?.body as Record<string, unknown>[];
    assertEquals(rows.length, 1);
    const [row] = rows as [Record<string, unknown>];
    assertEquals("embedding" in row, false);
    assertEquals((row.meta as { url: string }).url, "https://x.test/one-god-moved");
    const doc = second.writes.filter((w) => w.table === "ai_documents").at(-1)?.body as Record<
      string,
      unknown
    >;
    assertEquals(doc.url, "https://x.test/one-god-moved");
  } finally {
    second.restore();
  }
  // Nothing changed: nothing is written, and the fingerprint spares the fetch.
  const third = blogRun({
    link: "https://x.test/one-god",
    documents: [stored.document],
    passages: [stored.passage],
  });
  try {
    const result = await indexLibrary(db, {});
    assertEquals(result.documentsChanged, 0);
    assertEquals(third.writes, []);
  } finally {
    third.restore();
  }
});

Deno.test("a book is skipped on its ETag alone, and the fingerprint carries its listing", async () => {
  const real = globalThis.fetch;
  let etag: string | null = null;
  globalThis.fetch = ((_input: RequestInfo | URL, init?: RequestInit) => {
    assertEquals(init?.method, "HEAD");
    assertEquals(init?.signal instanceof AbortSignal, true);
    return Promise.resolve(
      new Response(null, {
        headers: { "content-length": "1000", ...(etag ? { etag } : {}) },
      }),
    );
  }) as typeof fetch;
  try {
    const db = createClient("http://db.test", "service", {
      auth: { persistSession: false },
    });
    const source = {
      id: "books",
      kind: "book",
      settings: {
        books: [
          {
            key: "n",
            title: "Nineteen",
            author: "Edip Yüksel",
            url: "https://cdn.wikisubmission.org/n.pdf",
          },
        ],
      },
    };
    const books = READERS.book;
    const without = [];
    for await (const d of books(db, source)) without.push(d);
    assertEquals(without[0]?.fingerprint, undefined);
    etag = '"abc"';
    const withEtag = [];
    for await (const d of books(db, source)) withEtag.push(d);
    assertEquals(
      withEtag[0]?.fingerprint,
      'https://cdn.wikisubmission.org/n.pdf|Nineteen|Edip Yüksel|"abc":1000',
    );
  } finally {
    globalThis.fetch = real;
  }
});

Deno.test("past the run's deadline a source is recorded as not reached rather than started", async () => {
  const real = globalThis.fetch;
  const reads: string[] = [];
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    reads.push(req.url);
    if (req.url.includes("/rest/v1/ai_sources")) {
      return Promise.resolve(
        Response.json([
          { id: "appendices", kind: "appendix", settings: {}, enabled: true },
          { id: "quran", kind: "quran", settings: {}, enabled: true },
        ]),
      );
    }
    return Promise.resolve(Response.json([]));
  }) as typeof fetch;
  try {
    const db = createClient("http://db.test", "service", {
      auth: { persistSession: false },
    });
    const gone = new AbortController();
    gone.abort();
    const result = await indexLibrary(db, { signal: gone.signal });
    assertEquals(result.failures, [
      "appendices: not reached, the run's deadline passed",
      "quran: not reached, the run's deadline passed",
    ]);
    assertEquals(result.documentsFailed, 0);
    assertEquals(reads.length, 1);
  } finally {
    globalThis.fetch = real;
  }
});

Deno.test("a document its source no longer has is removed, and only that one", async () => {
  const run = blogRun({
    link: "https://x.test/one-god",
    documents: [
      { id: 41, key: "7", content_hash: "", meta: {}, last_error: null },
      { id: 42, key: "8", content_hash: "", meta: {}, last_error: null },
    ],
    passages: [],
  });
  try {
    const db = createClient("http://db.test", "service", {
      auth: { persistSession: false },
    });
    const result = await indexLibrary(db, {});
    assertEquals(result.failures, []);
    assertEquals(result.documentsRemoved, 1);
    const removed = run.writes.filter((w) => w.table === "ai_documents" && w.method === "DELETE");
    assertEquals(removed.length, 1);
    assertEquals(removed[0]?.url.includes("id=in.(42)"), true);
  } finally {
    run.restore();
  }
});

Deno.test("a book list with an entry it refuses yields the rest, then fails the source", async () => {
  // The Library import reads books as this test does: it keeps every book yielded, and a source
  // that throws is incomplete, so no work of it is marked as gone from the source.
  const real = globalThis.fetch;
  const url = "https://cdn.wikisubmission.org/n.pdf";
  const fetched: string[] = [];
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    fetched.push(`${req.method} ${req.url}`);
    return Promise.resolve(
      new Response(null, {
        headers: { etag: '"abc"', "content-length": "1000" },
      }),
    );
  }) as typeof fetch;
  try {
    const db = createClient("http://db.test", "service", {
      auth: { persistSession: false },
    });
    const source = {
      id: "books",
      kind: "book",
      settings: {
        books: [
          { key: "n", title: "Nineteen", author: "Edip Yüksel", url },
          {
            key: "inside",
            title: "Inside",
            author: "A",
            url: "http://10.0.0.1/x.pdf",
          },
        ],
      },
    };
    const keys: string[] = [];
    let failure = "";
    try {
      for await (const doc of READERS.book(db, source)) {
        keys.push(doc.key);
        assertEquals(doc.fingerprint, `${url}|Nineteen|Edip Yüksel|"abc":1000`);
        assertEquals(doc.meta?.author, "Edip Yüksel");
      }
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
    }
    assertEquals(keys, ["n"]);
    assertEquals(
      failure,
      "settings refused: inside: http://10.0.0.1/x.pdf is not an https address on cdn.wikisubmission.org",
    );
    // The refused address is never asked for.
    assertEquals(fetched, [`HEAD ${url}`]);
  } finally {
    globalThis.fetch = real;
  }
});

Deno.test("an appendix passage is told the heading it starts under, not its page's first", async () => {
  const real = globalThis.fetch;
  const runs = (text: string) => ({ runs: [{ t: text }] });
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    if (req.url.includes("/rest/v1/quran_documents")) {
      return Promise.resolve(
        Response.json([
          {
            key: "appendix-1",
            appendix_number: 1,
            title: "One God",
          },
        ]),
      );
    }
    if (req.url.includes("/rest/v1/quran_document_blocks")) {
      return Promise.resolve(
        Response.json([
          { position: 0, kind: "heading", page: "375", content: runs("Alpha") },
          {
            position: 1,
            kind: "paragraph",
            page: "375",
            content: runs(sentence(200)),
          },
          { position: 2, kind: "heading", page: "375", content: runs("Beta") },
          {
            position: 3,
            kind: "paragraph",
            page: "375",
            content: runs(sentence(200)),
          },
        ]),
      );
    }
    return Promise.resolve(new Response("unexpected", { status: 500 }));
  }) as typeof fetch;
  try {
    const db = createClient("http://db.test", "service", {
      auth: { persistSession: false },
    });
    const documents = [];
    for await (const d of READERS.appendix(db, {
      id: "appendices",
      kind: "appendix",
      settings: {},
    })) {
      documents.push(d);
    }
    const passages = (await documents[0]?.passages()) ?? [];
    assertEquals(passages.length > 1, true);
    assertEquals(passages[0]?.context, "Appendix 1, One God. Alpha");
    assertEquals(passages.at(-1)?.context, "Appendix 1, One God. Beta");
    assertEquals(passages.at(-1)?.locator, "Page 375");
    // Each passage keeps the block it starts on, where a result or a citation lands, and where
    // each of its blocks starts in it, so a place inside lands on its own block.
    assertEquals(passages[0]?.meta?.page, "375");
    assertEquals(passages[0]?.meta?.block, 0);
    const starts = passages[0]?.meta?.blocks as Array<[number, number]>;
    assertEquals(starts[0], [0, 0]);
    assertEquals(starts[1], [6, 1]);
    assertEquals(
      passages[0]?.body.slice(starts[1]?.[0]).startsWith(sentence(1).split(" ")[0] ?? ""),
      true,
    );
    assertEquals(typeof passages.at(-1)?.meta?.block, "number");
  } finally {
    globalThis.fetch = real;
  }
});

Deno.test("two places in one document are two sources, and a citation past 99 is read", () => {
  const many = Array.from({ length: 104 }, (_, i) =>
    passage({ id: `p${i + 1}`, locator: `${i}:00`, meta: {} }),
  );
  const { text, sources } = readCitations("Mercy [2], and again [5]. Late [104].", many, () => 0);
  assertEquals(text, "Mercy\u00b9, and again\u00b2. Late\u00b3.");
  assertEquals(
    sources.map((s) => ("detail" in s ? s.detail : "")),
    ["1:00", "4:00", "103:00"],
  );
});

Deno.test("a verse key the model puts in square brackets is a source, as the site links it", () => {
  const { text, sources } = readCitations(
    "He decreed mercy [6:12], and [6:500] is no verse.",
    [],
    (c) => (c === 6 ? 165 : 0),
  );
  assertEquals(text, "He decreed mercy [6:12], and [6:500] is no verse.");
  assertEquals(sources, [
    {
      kind: "verse",
      label: "6:12",
      chapter: 6,
      verse: 12,
    },
  ]);
});

Deno.test("a blog's new posts are imported once, read from two days before the newest held, each described", async () => {
  const real = globalThis.fetch;
  const asked: string[] = [];
  const imported: Array<{ p_key: string; p_data: { title: string; published_on: string } }> = [];
  const described: Array<{ id: string; title: string; shelf: string; text: string }> = [];
  const written: Array<{ url: string; body: { description: string } }> = [];
  const post = (id: number, date: string) => ({
    id,
    date: `${date}T08:00:00`,
    modified: `${date}T08:00:00`,
    link: `https://x.test/${id}`,
    title: { rendered: `Post ${id}` },
  });
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    const url = decodeURIComponent(req.url);
    if (url.includes("public-api.wordpress.com")) {
      asked.push(url);
      if (url.includes("/rest/v1.1/")) {
        return Response.json({
          posts: [
            { ID: 7, author: { name: "A" } },
            {
              ID: 8,
              author: { name: "B" },
            },
          ],
        });
      }
      if (url.includes("include=")) {
        return Response.json([
          { id: 7, content: { rendered: "<p>Held.</p>" } },
          { id: 8, content: { rendered: "<p>God alone.</p>" } },
        ]);
      }
      return Response.json([post(7, "2026-10-14"), post(8, "2026-10-20")]);
    }
    if (url.includes("/rest/v1/ai_sources")) {
      return Response.json([
        {
          id: "qurantalk",
          kind: "post",
          settings: { site: "x.wordpress.com", name: "Quran Talk" },
        },
      ]);
    }
    if (url.includes("/rest/v1/library_works")) {
      if (req.method === "PATCH") {
        written.push({ url, body: await req.json() });
        return Response.json([]);
      }
      if (url.includes("source_key=in.")) {
        return Response.json([{ source_key: "7" }]);
      }
      const newest = { published_on: "2026-10-14" };
      return Response.json(
        req.headers.get("accept")?.includes("vnd.pgrst.object") ? newest : [newest],
      );
    }
    if (url.includes("/rpc/import_library_work")) {
      imported.push(await req.json());
      return Response.json("00000000-0000-0000-0000-000000000001");
    }
    return new Response("unexpected", { status: 500 });
  }) as typeof fetch;
  try {
    const db = createClient("http://db.test", "service", {
      auth: { persistSession: false },
    });
    const result = await importNewWorks(db, {
      describe: async (work) => {
        described.push({
          id: work.id,
          title: work.title,
          shelf: work.shelf,
          text: work.text,
        });
        return "God alone is the subject, said in one line for the shelf.";
      },
    });
    assertEquals(result, { imported: 1, described: 1, failures: [] });
    // The describer reads the post as imported, and its line lands only on a still empty one.
    assertEquals(described, [
      {
        id: "00000000-0000-0000-0000-000000000001",
        title: "Post 8",
        shelf: "Community, Quran Talk Blog",
        text: "God alone.",
      },
    ]);
    assertEquals(written.length, 1);
    assertEquals(written[0].body, {
      description: "God alone is the subject, said in one line for the shelf.",
    });
    assertEquals(
      written[0].url.includes("id=eq.00000000-0000-0000-0000-000000000001") &&
        written[0].url.includes("description=eq."),
      true,
    );
    assertEquals(
      imported.map((i) => [i.p_key, i.p_data.title, i.p_data.published_on]),
      [["8", "Post 8", "2026-10-20"]],
    );
    // Both of the blog's lists are asked only for what is new.
    assertEquals(
      asked
        .filter((u) => !u.includes("include="))
        .every((u) => u.includes("after=2026-10-12T00:00:00.000Z")),
      true,
    );
  } finally {
    globalThis.fetch = real;
  }
});

Deno.test("a post whose line Claude cannot fit is imported all the same, and a failing line is a failure", async () => {
  const real = globalThis.fetch;
  const post = (id: number, date: string) => ({
    id,
    date: `${date}T08:00:00`,
    modified: `${date}T08:00:00`,
    link: `https://x.test/${id}`,
    title: { rendered: `Post ${id}` },
  });
  let patched = 0;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    const url = decodeURIComponent(req.url);
    if (url.includes("public-api.wordpress.com")) {
      if (url.includes("/rest/v1.1/")) {
        return Response.json({
          posts: [
            { ID: 8, author: { name: "B" } },
            {
              ID: 9,
              author: { name: "B" },
            },
          ],
        });
      }
      if (url.includes("include=")) {
        return Response.json([
          { id: 8, content: { rendered: "<p>God alone.</p>" } },
          { id: 9, content: { rendered: "<p>Worship God alone.</p>" } },
        ]);
      }
      return Response.json([post(8, "2026-10-20"), post(9, "2026-10-21")]);
    }
    if (url.includes("/rest/v1/ai_sources")) {
      return Response.json([
        {
          id: "qurantalk",
          kind: "post",
          settings: { site: "x.wordpress.com", name: "Quran Talk" },
        },
      ]);
    }
    if (url.includes("/rest/v1/library_works")) {
      if (req.method === "PATCH") {
        patched++;
        return Response.json([]);
      }
      if (url.includes("source_key=in.")) return Response.json([]);
      const newest = { published_on: "2026-10-19" };
      return Response.json(
        req.headers.get("accept")?.includes("vnd.pgrst.object") ? newest : [newest],
      );
    }
    if (url.includes("/rpc/import_library_work")) {
      return Response.json("00000000-0000-0000-0000-000000000002");
    }
    return new Response("unexpected", { status: 500 });
  }) as typeof fetch;
  try {
    const db = createClient("http://db.test", "service", {
      auth: { persistSession: false },
    });
    const result = await importNewWorks(db, {
      describe: (work) =>
        work.title === "Post 8"
          ? Promise.resolve(null)
          : Promise.reject(new Error("Claude answered 529")),
    });
    assertEquals(result.imported, 2);
    assertEquals(result.described, 0);
    assertEquals(patched, 0);
    assertEquals(result.failures, ["qurantalk 9 description: Claude answered 529"]);
  } finally {
    globalThis.fetch = real;
  }
});

Deno.test("a post left without a line takes it in the day's retry, if under a week old", async () => {
  const real = globalThis.fetch;
  const described: Array<{ id: string; author: string; shelf: string; text: string }> = [];
  const written: Array<{ url: string; body: { description: string } }> = [];
  const asked: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    const url = decodeURIComponent(req.url);
    asked.push(url);
    if (url.includes("public-api.wordpress.com")) {
      return Response.json(url.includes("/rest/v1.1/") ? { posts: [] } : []);
    }
    if (url.includes("/rest/v1/ai_sources")) {
      return Response.json([
        {
          id: "qurantalk",
          kind: "post",
          settings: { site: "x.wordpress.com", name: "Quran Talk" },
        },
      ]);
    }
    if (url.includes("/rest/v1/library_works")) {
      if (req.method === "PATCH") {
        written.push({ url, body: await req.json() });
        return Response.json([]);
      }
      if (url.includes("description=eq.")) {
        return Response.json([{ id: "w1", title: "An older post", format: "article" }]);
      }
      const newest = { published_on: "2026-10-14" };
      return Response.json(
        req.headers.get("accept")?.includes("vnd.pgrst.object") ? newest : [newest],
      );
    }
    if (url.includes("/rest/v1/library_catalog")) {
      return Response.json([{ id: "w1", author: "A" }]);
    }
    if (url.includes("/rest/v1/library_text_parts")) {
      return Response.json([{ body: "God alone." }, { body: "Nothing else." }]);
    }
    return new Response("unexpected", { status: 500 });
  }) as typeof fetch;
  try {
    const db = createClient("http://db.test", "service", {
      auth: { persistSession: false },
    });
    const result = await importNewWorks(db, {
      describe: (work) => {
        described.push({ id: work.id, author: work.author, shelf: work.shelf, text: work.text });
        return Promise.resolve("God alone, in a line for the shelf.");
      },
      retry: true,
    });
    assertEquals(result, { imported: 0, described: 1, failures: [] });
    assertEquals(described, [
      { id: "w1", author: "A", shelf: "Quran Talk", text: "God alone.\nNothing else." },
    ]);
    assertEquals(written.length, 1);
    assertEquals(written[0].body, { description: "God alone, in a line for the shelf." });
    assertEquals(written[0].url.includes("description=eq."), true);
    // Only the past week's posts are tried again.
    assertEquals(
      asked.some((u) => u.includes("description=eq.") && u.includes("published_on=gte.")),
      true,
    );
  } finally {
    globalThis.fetch = real;
  }
});

Deno.test("an issue counts from the first of its month, bonus issues too", () => {
  const now = new Date("2026-06-15T00:00:00Z");
  assertEquals(issueBegun("2026-jun", now), true);
  assertEquals(issueBegun("2026-may", now), true);
  assertEquals(issueBegun("2026-jul", now), false);
  assertEquals(issueBegun("1990-jan_2", now), true);
  assertEquals(issueBegun("odd", now), false);
});

Deno.test("the hourly run imports the newsletter's issues it lacks, and reads no other", async () => {
  const real = globalThis.fetch;
  const asked: string[] = [];
  const imported: Array<Record<string, unknown>> = [];
  const described: string[] = [];
  const root = "https://www.masjidtucson.org/publications/books/sp/";
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const req = new Request(input, init);
    const url = req.url;
    asked.push(url);
    if (url === `${root}index.html`)
      return new Response(
        '<a href="2026/may/page1.html">May</a><a href="2026/jun/page1.html">June</a><a href="2099/dec/page1.html">Ahead</a>',
      );
    if (url === `${root}tab_index.html`) return new Response("");
    if (url === `${root}2026/jun/page1.html`)
      return new Response(
        `<!-- InstanceBeginEditable name="editPage1Title" --><h1>Patience</h1><!-- InstanceEndEditable -->
         <!-- InstanceBeginEditable name="editPage1Article" --><p>God is with the patient.</p><p class="verse">[2:153] O you who believe, seek help through patience.</p><!-- InstanceEndEditable -->`,
      );
    if (url.includes("/rest/v1/ai_sources")) {
      return Response.json([{ id: "newsletters", kind: "newsletter", settings: {} }]);
    }
    if (url.includes("/rest/v1/library_works")) {
      if (req.method === "PATCH") return Response.json([]);
      if (url.includes("select=published_on")) {
        const newest = { published_on: "2026-05-01" };
        return Response.json(
          req.headers.get("accept")?.includes("vnd.pgrst.object") ? newest : [newest],
        );
      }
      // Every issue held, and then which of those read are held: May alone.
      return Response.json([{ source_key: "2026-may" }]);
    }
    if (url.includes("/rpc/import_library_work")) {
      imported.push(await req.json());
      return Response.json("00000000-0000-0000-0000-000000000002");
    }
    return new Response("unexpected", { status: 500 });
  }) as typeof fetch;
  try {
    const db = createClient("http://db.test", "service", { auth: { persistSession: false } });
    const result = await importNewWorks(db, {
      describe: (work) => {
        described.push(work.title);
        return Promise.resolve("Patience as God's company, in a line for the shelf.");
      },
      retry: false,
    });
    assertEquals(result, { imported: 1, described: 1, failures: [] });
    assertEquals(
      imported.map((i) => i.p_key),
      ["2026-jun"],
    );
    assertEquals(described, ["Submitters Perspective, June 2026"]);
    // The held issue and the one of a month not begun are never fetched.
    assertEquals(
      asked.some((u) => u.includes("2026/may/") || u.includes("2099/dec/")),
      false,
    );
    // Its pieces keep their shapes, as the full import's do.
    const data = imported[0]?.p_data as
      | { parts: Array<{ meta: Record<string, unknown> }> }
      | undefined;
    const parts = data?.parts ?? [];
    assertEquals(
      parts.map((p) => p.meta.shape ?? "paragraph"),
      ["heading", "paragraph", "quote"],
    );
  } finally {
    globalThis.fetch = real;
  }
});

Deno.test("a work's line is asked of Claude once and kept as the column takes it", async () => {
  const real = globalThis.fetch;
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  Deno.env.set("ANTHROPIC_API_KEY", "anthropic");
  const sent: Array<Record<string, unknown>> = [];
  const events = [
    {
      type: "message_start",
      message: { usage: { input_tokens: 50, output_tokens: 1 } },
    },
    {
      type: "content_block_start",
      index: 0,
      content_block: { type: "text", text: "" },
    },
    {
      type: "content_block_delta",
      index: 0,
      delta: {
        type: "text_delta",
        text: '{"description": "Worship of God alone \u2014 the first commandment, kept in the Quran!"}',
      },
    },
    { type: "content_block_stop", index: 0 },
    {
      type: "message_delta",
      delta: { stop_reason: "end_turn" },
      usage: { output_tokens: 30 },
    },
    { type: "message_stop" },
  ];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    if (!req.url.startsWith("https://api.anthropic.com/v1/messages")) {
      return new Response("unexpected", { status: 500 });
    }
    sent.push(await req.json());
    const text = events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join("");
    return new Response(text, {
      headers: { "content-type": "text/event-stream" },
    });
  }) as typeof fetch;
  try {
    const { Tally } = await import("../write/common.ts");
    const tally = new Tally(1);
    const line = await describeWork(
      {
        id: "w",
        title: "Post 8",
        author: "B",
        format: "article",
        shelf: "Community, Quran Talk Blog",
        text: "God alone.",
      },
      tally,
    );
    assertEquals(line, "Worship of God alone, the first commandment, kept in the Quran.");
    assertEquals(sent.length, 1);
    assertEquals(sent[0].model, "claude-opus-5-6");
    assertEquals(String(sent[0].system).startsWith("You write the line about a work"), true);
    assertEquals(tally.dollars() > 0, true);
    assertEquals(keep("Too short."), null);
  } finally {
    globalThis.fetch = real;
    if (key === undefined) Deno.env.delete("ANTHROPIC_API_KEY");
    else Deno.env.set("ANTHROPIC_API_KEY", key);
  }
});

Deno.test("of two runs that start at once the database admits one; a start it cannot record is refused", async () => {
  const real = globalThis.fetch;
  let inserts = 0;
  let reads: "none" | "stale" | "away" = "none";
  const closed: Array<Record<string, unknown>> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    if (!req.url.includes("/rest/v1/ai_runs")) return new Response("unexpected", { status: 500 });
    if (req.method === "GET") {
      if (reads === "away")
        return Response.json({ message: "the runs table is away" }, { status: 500 });
      if (reads === "stale") {
        return Response.json([
          { id: "old", started_at: new Date(Date.now() - 3_600_000).toISOString() },
        ]);
      }
      return Response.json([]);
    }
    if (req.method === "PATCH") {
      closed.push(await req.json());
      return new Response(null, { status: 204 });
    }
    inserts++;
    if (inserts === 1) return Response.json({ id: "run-1" }, { status: 201 });
    return Response.json(
      {
        code: "23505",
        message: 'duplicate key value violates unique constraint "ai_runs_one_open"',
      },
      { status: 409 },
    );
  }) as typeof fetch;
  try {
    const db = createClient("http://db.test", "service", { auth: { persistSession: false } });
    const a = { startedAt: new Date().toISOString(), sources: [], staleMs: 60_000 };
    assertEquals(await beginRun(db, a), { admitted: true, id: "run-1" });
    // The second start reads no open run too, since both read before either wrote; its insert
    // is the one the index refuses, and it leaves as it would for a run it had seen.
    const second = await beginRun(db, a);
    assertEquals(second.admitted, false);
    assertEquals(second.admitted === false && second.reason, "another run");
    // A run older than the deadline is closed as interrupted, then this one is recorded.
    reads = "stale";
    inserts = 0;
    assertEquals(await beginRun(db, a), { admitted: true, id: "run-1" });
    assertEquals(closed.length, 1);
    assertEquals(closed[0]?.ok, false);
    assertEquals(String(closed[0]?.error).startsWith("interrupted"), true);
    // Ownership unknown: no work.
    reads = "away";
    inserts = 0;
    const refused = await beginRun(db, a);
    assertEquals(refused.admitted === false && refused.reason, "refused");
    assertEquals(inserts, 0);
  } finally {
    globalThis.fetch = real;
  }
});
