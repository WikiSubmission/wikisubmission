import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  plainState,
  type ReaderState,
  raise,
  readerHref,
  routeOf,
  searchHref,
  stackFrom,
  studyHref,
  verseHref,
  withSettings,
  withStack,
} from "./href.ts";
import {
  keysOf,
  MAX_MESSAGE,
  MAX_QUERY,
  MAX_SEARCH_ROWS,
  MAX_SHEETS,
  placeBeside,
  type QuranQuery,
  quranQuery,
  rowsFrom,
  SEARCH_ROWS,
  samePage,
  settingsFrom,
  settingsParams,
  toggleBeside,
  writeParams,
} from "./params.ts";
import { keep, MAX_TABS, type ReaderTab, tabHref, tabKey } from "./tabs.ts";

const url = (href: string) => new URL(href, "http://reader");

describe("quranQuery", () => {
  test("reads a repeated parameter once, the first", () => {
    assert.equal(quranQuery({ q: ["mercy", "justice"] }).q, "mercy");
    assert.equal(quranQuery(new URLSearchParams("q=mercy&q=justice")).q, "mercy");
  });

  test("trims, and drops what is empty", () => {
    assert.deepEqual(quranQuery({ q: "  mercy  ", c: "  " }), { q: "mercy" });
  });

  test("cuts a long query at its length and its words", () => {
    assert.equal(quranQuery({ q: "a".repeat(400) }).q?.length, MAX_QUERY);
    const words = Array.from({ length: 20 }, (_, i) => `w${i}`).join(" ");
    assert.equal(quranQuery({ q: words }).q?.split(" ").length, 12);
  });

  test("keeps a list of references whole", () => {
    const refs = Array.from({ length: 15 }, (_, i) => `2:${i + 1}`).join(", ");
    assert.equal(quranQuery({ q: refs }).q, refs);
  });

  test("reads only our translations, and the default as absent", () => {
    assert.equal(quranQuery({ t: "french" }).t, "french");
    assert.equal(quranQuery({ t: "constructor" }).t, undefined);
    assert.equal(quranQuery({ t: "__proto__" }).t, undefined);
    assert.deepEqual(quranQuery({ also: "turkish, german,toString,turkish" }).also, [
      "turkish",
      "german",
    ]);
  });

  test("reads the Arabic and the mode only as they are written", () => {
    assert.equal(quranQuery({ arabic: "1" }).arabic, true);
    assert.equal(quranQuery({ arabic: "yes" }).arabic, undefined);
    assert.equal(quranQuery({ translit: "1" }).translit, true);
    assert.equal(quranQuery({ translit: "on" }).translit, undefined);
    // Subtitles and footnotes are on unless the address turns them off.
    assert.equal(quranQuery({ subtitles: "0" }).subtitles, false);
    assert.equal(quranQuery({ notes: "0" }).notes, false);
    assert.equal(quranQuery({ subtitles: "1" }).subtitles, undefined);
    assert.equal(settingsFrom(quranQuery({})).subtitles, true);
    assert.equal(settingsFrom(quranQuery({ notes: "0" })).notes, false);
    assert.equal(
      settingsParams({ ...plainState, subtitles: false, notes: false }).toString(),
      "subtitles=0&notes=0",
    );
    assert.equal(quranQuery({ words: "1" }).words, true);
    assert.equal(quranQuery({ words: "on" }).words, undefined);
    // The old Words mode is Verses word by word.
    assert.deepEqual(quranQuery({ mode: "words" }), { mode: "verses", words: true });
    // Any mode the address names is kept, the default too: without one a sura opens in the last chosen.
    assert.equal(quranQuery({ mode: "verses" }).mode, "verses");
    assert.equal(quranQuery({ mode: "reading" }).mode, "reading");
    assert.equal(quranQuery({ mode: "scroll" }).mode, undefined);
  });

  test("reads numbers, bounding the rows", () => {
    assert.equal(quranQuery({ verse: "255" }).verse, 255);
    assert.equal(quranQuery({ block: "1e1" }).block, undefined);
    assert.equal(quranQuery({ n: "999" }).n, MAX_SEARCH_ROWS);
    assert.equal(quranQuery({ n: "0" }).n, 1);
    assert.equal(quranQuery({ n: "abc" }).n, undefined);
    assert.equal(rowsFrom(quranQuery({})), SEARCH_ROWS);
  });

  test("reads the sheets, one of each kind, the later winning and taking the top", () => {
    const q = new URLSearchParams(
      "open=verse:2:255&open=root:rHm:2:255:3&open=chat&open=verse:3:1&open=nonsense",
    );
    assert.deepEqual(quranQuery(q).open, [
      { kind: "root", root: "ر ح م", word: { chapter: 2, verse: 255, position: 3 } },
      { kind: "chat" },
      { kind: "verse", chapter: 3, verse: 1 },
    ]);
    assert.equal(quranQuery({ open: "verse:2" }).open, undefined);
  });

  test("names no verse past a sura's end", () => {
    assert.equal(quranQuery({ open: "verse:1:30" }).open, undefined);
    assert.equal(quranQuery({ open: "sura:9:128" }).open, undefined);
    assert.deepEqual(quranQuery({ open: "verse:9:127" }).open, [
      { kind: "verse", chapter: 9, verse: 127 },
    ]);
  });

  test("reads back what raise writes, an address appended to included", () => {
    const stack = raise([{ kind: "verse", chapter: 2, verse: 255 }, { kind: "chat" }], {
      kind: "verse",
      chapter: 3,
      verse: 1,
    });
    const href = withStack("/quran/2", stack);
    assert.deepEqual(stackFrom(url(href).searchParams), stack);
    // An address a tool appended a sheet to reads as raise would have written it.
    assert.deepEqual(
      stackFrom(url("/quran/2?open=verse:2:255&open=chat&open=verse:3:1").searchParams),
      stack,
    );
  });

  test("reads a document's sheet: the introduction as 0, an appendix by number", () => {
    assert.deepEqual(quranQuery({ open: "document:0" }).open, [{ kind: "document", number: 0 }]);
    assert.deepEqual(quranQuery({ open: "document:19" }).open, [{ kind: "document", number: 19 }]);
    assert.equal(quranQuery({ open: "document:1e1" }).open, undefined);
    assert.equal(
      withStack("/quran/2", [{ kind: "document", number: 19 }]),
      "/quran/2?open=document:19",
    );
  });

  test("reads Bookmarks' sheet, raised over what is open and read back as written", () => {
    assert.deepEqual(quranQuery({ open: "bookmarks" }).open, [{ kind: "bookmarks" }]);
    assert.equal(quranQuery({ open: "bookmarks:2" }).open, undefined);
    const stack = raise([{ kind: "verse", chapter: 2, verse: 255 }], { kind: "bookmarks" });
    const href = withStack("/quran/2", stack);
    assert.equal(href, "/quran/2?open=verse:2:255&open=bookmarks");
    assert.deepEqual(stackFrom(url(href).searchParams), stack);
    // Raised again from a sheet over it, it comes back on top rather than twice.
    assert.deepEqual(
      stackFrom(url("/quran?open=bookmarks&open=sura:2&open=bookmarks").searchParams),
      [{ kind: "sura", chapter: 2 }, { kind: "bookmarks" }],
    );
  });

  test("holds a sheet of every kind at once", () => {
    const every =
      "open=verse:2:255&open=root:rHm&open=sura:3&open=document:19&open=chat&open=bookmarks";
    assert.equal(quranQuery(new URLSearchParams(every)).open?.length, MAX_SHEETS);
  });

  test("reads a sura's sheet, at a verse or at its top", () => {
    assert.deepEqual(quranQuery({ open: "sura:27:40" }).open, [
      { kind: "sura", chapter: 27, verse: 40 },
    ]);
    assert.deepEqual(quranQuery({ open: "sura:27" }).open, [{ kind: "sura", chapter: 27 }]);
    assert.equal(quranQuery({ open: "sura:115" }).open, undefined);
    assert.equal(
      withStack("/quran", [
        { kind: "verse", chapter: 27, verse: 40 },
        { kind: "sura", chapter: 27, verse: 40 },
      ]),
      "/quran?open=verse:27:40&open=sura:27:40",
    );
  });

  test("bounds the chat's first message", () => {
    assert.equal(quranQuery({ ask: "a".repeat(2000) }).ask?.length, MAX_MESSAGE);
  });

  test("drops what it does not know", () => {
    assert.deepEqual(quranQuery({ foo: "bar" }), {});
  });
});

describe("writeParams", () => {
  test("leaves default languages out and keeps a named mode", () => {
    assert.equal(writeParams({ t: "english", also: [], arabic: true, q: "" }).toString(), "");
    assert.equal(writeParams({ t: "english", mode: "reading" }).toString(), "mode=reading");
  });

  test("writes in table order, repeats as repeats", () => {
    const q = writeParams({
      open: [{ kind: "verse", chapter: 2, verse: 255 }, { kind: "chat" }],
      q: "mercy",
      t: "french",
    });
    assert.equal(q.toString(), "t=french&q=mercy&open=verse%3A2%3A255&open=chat");
  });

  test("a default written over a page's own value leaves that value", () => {
    const q = new URLSearchParams("t=1234");
    assert.equal(writeParams({ t: "english" }, q).toString(), "t=1234");
    assert.equal(
      writeParams({ t: "french" }, new URLSearchParams("t=german")).toString(),
      "t=french",
    );
  });

  test("reads back what it wrote", () => {
    const values = {
      t: "turkish",
      also: ["english", "german"],
      arabic: false,
      mode: "reading",
      q: "2:3, 8:4-5",
      n: 200,
      verse: 4,
      block: 12,
      open: [{ kind: "verse", chapter: 8, verse: 4 }],
      ask: "Explain verse 8:4.",
    } satisfies QuranQuery;
    assert.deepEqual(quranQuery(writeParams(values)), values);
  });
});

describe("settings", () => {
  test("an appended language that is the primary is dropped", () => {
    const s = settingsFrom(quranQuery({ t: "french", also: "french,turkish" }));
    assert.deepEqual(s, {
      primary: "french",
      also: ["turkish"],
      arabic: true,
      translit: false,
      subtitles: true,
      notes: true,
      words: false,
      original: false,
      pairs: [],
    });
  });

  test("Reading's pairs stand in one order, each once, and never the primary", () => {
    const s = settingsFrom(
      quranQuery({ t: "french", with: "turkish,translit,french,arabic,nope,arabic" }),
    );
    assert.deepEqual(s.pairs, ["arabic", "translit", "turkish"]);
    assert.equal(settingsParams(s).get("with"), "arabic,translit,turkish");
  });

  test("another translation joins the set of the layout read, and leaves it", () => {
    const s = settingsFrom(quranQuery({ also: "french", with: "arabic" }));
    const verses = toggleBeside(s, "turkish", "verses");
    assert.deepEqual(verses.also, ["french", "turkish"]);
    assert.deepEqual(verses.pairs, ["arabic"]);
    assert.deepEqual(toggleBeside(verses, "french", "verses").also, ["turkish"]);
    const reading = toggleBeside(s, "turkish", "reading");
    assert.deepEqual(reading.pairs, ["arabic", "turkish"]);
    assert.deepEqual(reading.also, ["french"]);
    assert.deepEqual(toggleBeside(reading, "turkish", "reading").pairs, ["arabic"]);
  });

  test("a place among the translations beside takes another, one more, or none", () => {
    const s = settingsFrom(quranQuery({ also: "french,german", with: "arabic,turkish" }));
    assert.deepEqual(placeBeside(s, 2, "turkish", "verses").also, ["french", "german", "turkish"]);
    assert.deepEqual(placeBeside(s, 0, "spanish", "verses").also, ["spanish", "german"]);
    assert.deepEqual(placeBeside(s, 0, "german", "verses").also, ["german"]);
    assert.deepEqual(placeBeside(s, 0, null, "verses").also, ["german"]);
    assert.deepEqual(placeBeside(s, 0, null, "verses").pairs, ["arabic", "turkish"]);
    assert.deepEqual(placeBeside(s, 1, "french", "reading").pairs, ["arabic", "turkish", "french"]);
    assert.deepEqual(placeBeside(s, 0, null, "reading").pairs, ["arabic"]);
    assert.deepEqual(placeBeside(s, 0, null, "reading").also, ["french", "german"]);
  });

  test("English alone is a bare address", () => {
    assert.equal(settingsParams(plainState).toString(), "");
  });

  test("the classes cover the table", () => {
    assert.deepEqual(keysOf("setting"), [
      "t",
      "also",
      "arabic",
      "translit",
      "subtitles",
      "notes",
      "words",
      "original",
      "with",
      "mode",
    ]);
    assert.deepEqual(keysOf("page"), ["q", "n"]);
    assert.deepEqual(keysOf("landing"), ["verse", "block", "ask"]);
    assert.deepEqual(keysOf("overlay"), ["open"]);
  });
});

describe("samePage", () => {
  test("ignores where a link landed and what is over the page", () => {
    assert.ok(samePage(url("/quran/2?verse=4&open=chat"), url("/quran/2?open=verse:2:4")));
  });

  test("tells settings and pages apart", () => {
    assert.ok(!samePage(url("/quran/2?t=french"), url("/quran/2")));
    assert.ok(!samePage(url("/quran/search?q=a"), url("/quran/search?q=b")));
    assert.ok(!samePage(url("/quran/2"), url("/quran/3")));
  });
});

describe("readerHref", () => {
  const french: ReaderState = { ...plainState, primary: "french", arabic: false };

  test("writes every route", () => {
    assert.equal(readerHref(plainState), "/quran");
    assert.equal(
      readerHref({ ...french, route: { kind: "chapter", chapter: 2 } }),
      "/quran/2?t=french&arabic=0",
    );
    assert.equal(readerHref({ ...plainState, route: { kind: "chapters" } }), "/quran/chapters");
    assert.equal(
      readerHref({ ...plainState, route: { kind: "introduction" } }),
      "/quran/introduction",
    );
    assert.equal(
      readerHref({ ...plainState, route: { kind: "appendix", appendix: 8 } }),
      "/quran/appendices/8",
    );
    assert.equal(
      readerHref({ ...plainState, route: { kind: "search", query: "mercy" } }),
      "/quran/search?q=mercy",
    );
    assert.equal(
      readerHref({ ...plainState, route: { kind: "search", query: "" } }),
      "/quran/search",
    );
  });

  test("carries whatever mode the reader named, and the words", () => {
    const reading = {
      ...plainState,
      mode: "reading" as const,
      route: { kind: "chapter" as const, chapter: 1 },
    };
    assert.equal(readerHref(reading), "/quran/1?mode=reading");
    assert.equal(readerHref({ ...reading, mode: "verses" }), "/quran/1?mode=verses");
    assert.equal(readerHref({ ...reading, mode: undefined }), "/quran/1");
    assert.equal(
      readerHref({ ...reading, mode: "verses", words: true }),
      "/quran/1?words=1&mode=verses",
    );
  });

  test("lands on a verse after the settings", () => {
    assert.equal(verseHref(french, 12, 4), "/quran/12?t=french&arabic=0&verse=4");
    assert.equal(searchHref(plainState, "mercy", 500), "/quran/search?q=mercy&n=500");
  });

  test("sets the sheets and reads them back", () => {
    const href = studyHref(plainState, 2, 255);
    assert.equal(href, "/quran/2?open=verse:2:255");
    const stacked = withStack(href, [...stackFrom(url(href).searchParams), { kind: "chat" }], "Hi");
    assert.equal(stacked, "/quran/2?open=verse:2:255&open=chat&ask=Hi");
    assert.equal(withStack(stacked, []), "/quran/2");
  });
});

describe("routeOf", () => {
  test("reads every route readerHref writes", () => {
    for (const route of [
      { kind: "index" },
      { kind: "chapter", chapter: 2 },
      { kind: "chapters" },
      { kind: "search", query: "" },
      { kind: "introduction" },
      { kind: "appendices" },
      { kind: "appendix", appendix: 19 },
      { kind: "bookmarks" },
    ] as const) {
      const href = readerHref({ ...plainState, route });
      assert.deepEqual(routeOf(url(href).pathname), route, href);
    }
  });

  test("knows no page past the book or outside the reader", () => {
    for (const path of [
      "/quran/0",
      "/quran/115",
      "/quran/2/3",
      "/quran/appendices/0",
      "/topics/the-arabs",
      "/about",
    ])
      assert.equal(routeOf(path), null, path);
  });
});

describe("withSettings", () => {
  test("keeps the page and its sheets, drops the landing marks", () => {
    assert.equal(
      withSettings("/quran/search?q=mercy&n=500&open=verse:2:255&verse=3&ask=Hi", {
        ...plainState,
        primary: "french",
      }),
      "/quran/search?t=french&q=mercy&n=500&open=verse:2:255",
    );
  });

  test("replaces the settings it had", () => {
    assert.equal(
      withSettings("/quran/2?t=french&arabic=1&mode=words&open=chat", plainState),
      "/quran/2?open=chat",
    );
  });

  test("keeps what a page outside the reader says of itself", () => {
    const french = { ...plainState, primary: "french" as const };
    assert.equal(
      withSettings("/search?q=mercy&in=books&open=verse:2:255", french),
      "/search?t=french&q=mercy&in=books&open=verse:2:255",
    );
    assert.equal(
      withSettings("/library/work/a-talk?page=34&open=verse:2:255", french),
      "/library/work/a-talk?t=french&page=34&open=verse:2:255",
    );
    // A recording's moment shares the translation's key; the reader reads past it.
    const moment = withSettings("/library/work/a-talk?t=1234&open=verse:2:255", plainState);
    assert.equal(moment, "/library/work/a-talk?t=1234&open=verse:2:255");
    const both = withSettings(moment, french);
    assert.deepEqual(new URL(both, "http://x").searchParams.getAll("t"), ["french", "1234"]);
    assert.equal(quranQuery(new URL(both, "http://x").searchParams).t, "french");
  });
});

describe("tabs", () => {
  test("a tab drops its landing marks and keeps the sheets", () => {
    assert.equal(
      tabHref(url("/quran/2?mode=reading&verse=31&open=verse:2:31&ask=Hi")),
      "/quran/2?mode=reading&open=verse:2:31",
    );
  });

  test("a tab's key is its page, whatever the language or rows", () => {
    assert.equal(tabKey("/quran/2?t=french&mode=words"), "/quran/2");
    assert.equal(tabKey("/quran/search?t=french&q=mercy&n=500"), "/quran/search?q=mercy");
  });

  test("a kept tab goes first, the same page gives way to it, and the oldest goes past the limit", () => {
    const tab = (id: string, key: string): ReaderTab => ({
      id,
      key,
      href: key,
      place: { kind: "chapter", chapter: 1 } as ReaderTab["place"],
      scroll: 0,
    });
    const a = tab("a", "/quran/1");
    const b = tab("b", "/quran/2");
    assert.deepEqual(
      keep([a], b).map((t) => t.id),
      ["b", "a"],
    );
    // Kept again, a moves to the front; another tab of its page is replaced by it.
    assert.deepEqual(
      keep([b, a], { ...a, scroll: 9 }).map((t) => t.id),
      ["a", "b"],
    );
    assert.deepEqual(
      keep([b, a], tab("c", "/quran/1")).map((t) => t.id),
      ["c", "b"],
    );
    const many = Array.from({ length: MAX_TABS }, (_, i) => tab(`t${i}`, `/quran/${i + 10}`));
    const past = keep(many, tab("new", "/quran/99"));
    assert.equal(past.length, MAX_TABS);
    assert.equal(past[0]?.id, "new");
    assert.equal(past.at(-1)?.id, `t${MAX_TABS - 2}`);
  });
});
