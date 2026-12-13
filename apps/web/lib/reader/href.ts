import { type Chapter, DEFAULT_TRANSLATION, parseAppendix, parseChapter } from "@ws/quran";
import {
  dropReaders,
  keysOf,
  type Overlay,
  type ParamKey,
  type QuranQuery,
  quranQuery,
  type ReaderMode,
  raise,
  type Settings,
  settingsFrom,
  settingsParams,
  withQuery,
  writeParams,
} from "./params.ts";

export { DOCUMENTS } from "../../content/quran.ts";
export { raise };

/**
 * The Quran's front page. Every other reader route opens in the sheet over it. The frame reads it
 * through the Quran's `Work` (`work.ts`), which wraps this module.
 */
export const BASE = "/quran";

/** A sura as the dock's suggestions list it: the domain's chapter, cut to what they read. */
export type ChapterSummary = Pick<Chapter, "number" | "title" | "transliterated" | "verses">;

/** An appendix as the dock's suggestions list it. */
export interface AppendixSummary {
  number: number;
  title: string;
}

/*
 * The lists as the dock and the site search hold them. Here rather than beside the reads, so the
 * browser's search builds them without importing the server's cache.
 */
export const toChapterSummaries = (chapters: readonly ChapterSummary[]): ChapterSummary[] =>
  chapters.map(({ number, title, transliterated, verses }) => ({
    number,
    title,
    transliterated,
    verses,
  }));

export const toAppendixSummaries = (appendices: readonly AppendixSummary[]): AppendixSummary[] =>
  appendices.map(({ number, title }) => ({ number, title }));

/**
 * Which reader page a state is on, one kind per route. The kinds share their names with `Place`
 * where the two meet (index, chapter, search, chapters); a place adds what the dock shows, a route
 * only what its address needs.
 */
export type ReaderRoute =
  | { kind: "index" }
  | { kind: "chapter"; chapter: number }
  /** Every sura, as a grid of tiles. */
  | { kind: "chapters" }
  /** The results page: a query, possibly empty. */
  | { kind: "search"; query: string }
  | { kind: "introduction" }
  /** Every appendix, as a list. */
  | { kind: "appendices" }
  | { kind: "appendix"; appendix: number }
  /** The Library's topics, as a directory. */
  | { kind: "topics" }
  /** One topic: the positions readers may see under it and the works filed there. */
  | { kind: "topic"; slug: string }
  /** What the reader keeps to come back to: verses, suras, appendices and Library works. */
  | { kind: "bookmarks" }
  /** What the reader has read and searched. */
  | { kind: "history" }
  /** The Daily reading: today's, or an earlier day by its date (yyyy-mm-dd). */
  | { kind: "daily"; day?: string | undefined };

/** Everything the reader's URLs carry: how the reader reads, and which page. */
export interface ReaderState extends Settings {
  route: ReaderRoute;
}

/** A reader state with nothing open, for search from outside the reader. */
export const plainState: ReaderState = {
  route: { kind: "index" },
  primary: DEFAULT_TRANSLATION,
  also: [],
  arabic: true,
  translit: false,
  subtitles: true,
  notes: true,
  words: false,
  original: false,
  pairs: [],
};

/** The sura a state is reading, if any. Not book.ts's `chapterOf`, which reads a verse's id. */
export const chapterOfState = (state: ReaderState) =>
  state.route.kind === "chapter" ? state.route.chapter : null;

/**
 * The reader state a page's URL asks for: the settings, plus the route the page itself knows (the
 * open sura, the query, the document).
 */
export const readerStateFrom = (
  query: QuranQuery,
  route: ReaderRoute = { kind: "index" },
): ReaderState => ({ ...settingsFrom(query), route });

/**
 * Where the reader is, as the dock reports it. Each page says which place it is; the dock draws
 * the status from it and, in a sura, follows the verse in view.
 */
export type Place =
  | { kind: "index" }
  /** `mode` is the layout on screen, which the address may not name (the kept mode, the default). */
  | {
      kind: "chapter";
      chapter: number;
      title: string;
      /** The Arabic name in Latin letters: "As-Saaffaat". A tab kept before it was carried lacks it. */
      transliterated?: string | undefined;
      verses: number;
      mode: ReaderMode;
    }
  /**
   * A search; `total` is the count of its word matches, absent while the closest matches are still
   * being found (a staged search), since no count known up front would be the whole of it.
   */
  | { kind: "search"; query: string; total?: number | undefined }
  /** A set of passages; `caption` names what it is where a count would undersell it (the topics). */
  | { kind: "passages"; label: string; count: number; caption?: string | undefined }
  | { kind: "document"; title: string; caption?: string | undefined }
  /** Every sura, as a grid. */
  | { kind: "chapters"; count: number };

/**
 * The route a path is, the inverse of `readerHref` for the path alone: null outside the reader
 * or for a path it has no page at. A search's query lives in the address, not the path, so it
 * reads empty here.
 */
export function routeOf(path: string): ReaderRoute | null {
  if (path === BASE) return { kind: "index" };
  if (!path.startsWith(`${BASE}/`)) return null;
  const rest = path.slice(BASE.length + 1);
  switch (rest) {
    case "chapters":
      return { kind: "chapters" };
    case "search":
      return { kind: "search", query: "" };
    case "introduction":
      return { kind: "introduction" };
    case "appendices":
      return { kind: "appendices" };
    case "topics":
      return { kind: "topics" };
    case "bookmarks":
      return { kind: "bookmarks" };
    case "history":
      return { kind: "history" };
    case "daily":
      return { kind: "daily" };
  }
  const day = /^daily\/(\d{4}-\d{2}-\d{2})$/.exec(rest)?.[1];
  if (day !== undefined) return { kind: "daily", day };
  const topic = /^topics\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(rest)?.[1];
  if (topic !== undefined) return { kind: "topic", slug: topic };
  const appendix = /^appendices\/(\d{1,3})$/.exec(rest)?.[1];
  if (appendix !== undefined) {
    const n = parseAppendix(appendix);
    return n ? { kind: "appendix", appendix: n } : null;
  }
  const chapter = /^\d{1,3}$/.test(rest) ? parseChapter(rest) : null;
  return chapter ? { kind: "chapter", chapter } : null;
}

/** The results page for a query, keeping the settings. */
export const searchHref = (
  state: Settings,
  query: string,
  /** Rows per segment beyond the closest 100, for a reader who asked to see them all. */
  rows?: number,
) =>
  withQuery(
    `${BASE}/search`,
    writeParams(
      {
        q: query,
        ...(rows ? { n: rows } : {}),
      },
      settingsParams(state),
    ),
  );

/** The reader's URL for a state; English alone stays bare so cached pages match. */
export const readerHref = (state: ReaderState): string => {
  const { route } = state;
  switch (route.kind) {
    case "search":
      return searchHref(state, route.query);
    case "index":
      return withQuery(BASE, settingsParams(state));
    case "chapter":
      return withQuery(`${BASE}/${route.chapter}`, settingsParams(state));
    case "chapters":
      return withQuery(`${BASE}/chapters`, settingsParams(state));
    case "introduction":
      return withQuery(`${BASE}/introduction`, settingsParams(state));
    case "appendices":
      return withQuery(`${BASE}/appendices`, settingsParams(state));
    case "appendix":
      return withQuery(`${BASE}/appendices/${route.appendix}`, settingsParams(state));
    case "topics":
      return withQuery(`${BASE}/topics`, settingsParams(state));
    case "topic":
      return withQuery(`${BASE}/topics/${route.slug}`, settingsParams(state));
    case "bookmarks":
      return withQuery(`${BASE}/bookmarks`, settingsParams(state));
    case "history":
      return withQuery(`${BASE}/history`, settingsParams(state));
    case "daily":
      return withQuery(
        route.day ? `${BASE}/daily/${route.day}` : `${BASE}/daily`,
        settingsParams(state),
      );
  }
};

/** The same settings on another page. */
const hrefAt = (state: Settings, route: ReaderRoute) => readerHref({ ...state, route });

/** A sura, keeping the settings. */
export const suraHref = (state: Settings, chapter: number) =>
  hrefAt(state, { kind: "chapter", chapter });

/** An appendix page, keeping the settings for the way back. */
export const appendixHref = (state: Settings, n: number) =>
  hrefAt(state, { kind: "appendix", appendix: n });

/** Every appendix as a list, keeping the settings. */
export const appendicesHref = (state: Settings) => hrefAt(state, { kind: "appendices" });

/** Every sura as a grid of tiles, keeping the settings. */
export const chaptersHref = (state: Settings) => hrefAt(state, { kind: "chapters" });

/** The introduction, keeping the settings for the way back. */
export const introductionHref = (state: Settings) => hrefAt(state, { kind: "introduction" });

/** The front page, keeping the settings. */
export const indexHref = (state: Settings) => hrefAt(state, { kind: "index" });

/** The Library's topics as a directory, keeping the settings. */
export const topicsHref = (state: Settings) => hrefAt(state, { kind: "topics" });

/** The subjects of one kind (the Library's topics, the themes or the figures), as a directory. */
export const topicKindHref = (state: Settings, kind: "topic" | "theme" | "figure") => {
  const here = topicsHref(state);
  return `${here}${here.includes("?") ? "&" : "?"}kind=${kind}`;
};

/**
 * How a shelf's sheet sets its set (`?view=`): the suras and the appendices as posters unless asked
 * for as a list, every subject as a list unless asked for as a grid, as the front page's headings
 * open them, the title one way and the list glyph the other.
 */
export type SheetView = "list" | "grid";

/** A sheet's address with the way it sets its set. */
export const withView = (href: string, view: SheetView) =>
  `${href}${href.includes("?") ? "&" : "?"}view=${view}`;

/** The reader's bookmarks, keeping the settings. */
export const bookmarksHref = (state: Settings) => hrefAt(state, { kind: "bookmarks" });

/** The reader's history, keeping the settings. */
export const historyHref = (state: Settings) => hrefAt(state, { kind: "history" });

/** The Daily reading on today, keeping the settings. */
export const dailyHref = (state: Settings) => hrefAt(state, { kind: "daily" });

/** One topic's page, keeping the settings for the way back. */
export const topicHref = (state: Settings, slug: string) => hrefAt(state, { kind: "topic", slug });

/** An address with landing marks added after what it has. */
const landing = (href: string, marks: QuranQuery) => {
  const url = new URL(href, "http://reader");
  return withQuery(url.pathname, writeParams(marks, url.searchParams));
};

/** A block of the introduction (0) or an appendix, from a search result: the page lands on it. */
export const documentBlockHref = (state: Settings, n: number, block: number) =>
  landing(n === 0 ? introductionHref(state) : appendixHref(state, n), { block });

/** A verse in its sura: `/quran/12?verse=4`. The reader scrolls there and marks the verse live. */
export const verseHref = (state: Settings, chapter: number, verse: number) =>
  landing(suraHref(state, chapter), { verse });

/**
 * The full page of what a sheet holds, opened beside the page beneath: a sura or a verse in the
 * reader, a document at its block, the reader's lists. A root has no page of its own, and the
 * chat's sheet expands to its own page instead, so neither has one here.
 */
export const overlayPageHref = (state: Settings, o: Overlay): string | undefined => {
  switch (o.kind) {
    case "verse":
      return verseHref(state, o.chapter, o.verse);
    case "sura":
      return o.verse ? verseHref(state, o.chapter, o.verse) : suraHref(state, o.chapter);
    case "document":
      if (o.block !== undefined) return documentBlockHref(state, o.number, o.block);
      return o.number === 0 ? introductionHref(state) : appendixHref(state, o.number);
    case "bookmarks":
      return bookmarksHref(state);
    case "history":
      return historyHref(state);
    case "root":
    case "chat":
      return undefined;
  }
};

/** The sheets an address asks for, bottom first. Anything malformed is left out. */
export const stackFrom = (q: URLSearchParams): Overlay[] => quranQuery(q).open ?? [];

/** The chat's first message rides with the sheets and leaves with them. */
const ASK: ParamKey = "ask";

/** A path and its query, a key reading as a key: the colon needs no escaping in a query. */
const addressOf = (url: URL) => `${url.pathname}${url.search.replace(/%3A/gi, ":")}`;

/** An address with its sheets set; the rest of it is kept as it was. */
export function withStack(href: string, stack: Overlay[], ask?: string) {
  const url = new URL(href, "http://reader");
  for (const k of [...keysOf("overlay"), ASK]) url.searchParams.delete(k);
  writeParams({ open: stack, ...(ask ? { ask } : {}) }, url.searchParams);
  return addressOf(url);
}

/**
 * The address on screen in other settings: its page and the sheets over it kept, so a language
 * changed under a verse's sheet re-reads the sheet rather than closing it. The landing marks go,
 * as `readerHref` drops them, so the page holds its place instead of landing again. Only the
 * reader's own values are replaced: a page outside the reader keeps what its address says of
 * itself (the site search's `in=`, a Library work's `page=` or a recording's moment, `t=1234`).
 */
export function withSettings(href: string, settings: Settings) {
  const url = new URL(href, "http://reader");
  const rest = dropReaders(new URLSearchParams(url.searchParams), keysOf("setting", "landing"));
  const q = settingsParams(settings);
  for (const [k, v] of rest) q.append(k, v);
  url.search = q.toString();
  return addressOf(url);
}

/**
 * What the chat is first asked about one verse chosen among others in a selection. A verse's own
 * Ask begins a chat about the verse instead (`beginVerseChat`).
 */
export const askAbout = (key: string) => `Explain verse ${key}.`;

/**
 * The chat, as a sheet over the front page: `/quran?open=chat`. A first message, when given, is
 * set in the composer as the chat opens (`&ask=`), for the reader to send, and then dropped from
 * the address.
 */
export const chatHref = (state: Settings, ask?: string) =>
  withStack(indexHref(state), [{ kind: "chat" }], ask);

/** The chat's sheet opened on the account's saved chats, as Settings leads there. */
export const chatsHref = (state: Settings) => `${chatHref(state)}&view=chats`;

/** A verse's own sheet over its sura: `/quran/2?open=verse:2:255`. */
export const studyHref = (state: Settings, chapter: number, verse: number) =>
  withStack(suraHref(state, chapter), [{ kind: "verse", chapter, verse }]);
