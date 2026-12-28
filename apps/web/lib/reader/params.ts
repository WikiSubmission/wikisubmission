import {
  DEFAULT_TRANSLATION,
  hasVerse,
  isTranslation,
  MAX_SEARCH_ROWS,
  MAX_SEARCH_WORDS,
  parseAppendix,
  parseChapter,
  parseVerseKey,
  parseVerseRefs,
  rootFromSlug,
  rootSlug,
  TRANSLATIONS,
  type Translation,
} from "@ws/quran";

/*
 * The reader's address, in one place. Every parameter a Quran URL may carry is a row of `PARAMS`:
 * how its text is read, how a value is written back, the longest text read, and which of four
 * classes it is in. The class is what the rest of the reader asks about a parameter:
 *
 * - setting: how the reader reads (the languages, the mode). Every reader link carries them.
 * - page: which page it is, beside the path (a query, its sura, its rows).
 * - landing: where on the page a link lands, or what it does once (a verse, a block, the chat's
 *   first message). Two addresses differing only in these are one page.
 * - overlay: the sheets over the page.
 *
 * The ids and keys are wire values: renaming one here renames it in every shared link.
 */

/** What Next hands a page: a value, or several when the parameter repeats, or nothing. */
export type RawQuery = Record<string, string | string[] | undefined>;

/**
 * How a sura is laid out. Verses is the book's own order, one verse to a card, word by word where
 * the reader shows the words (`words`); Reading runs each section's verses together as prose. The
 * ids are wire values in `?mode=`: renaming a label here never renames them. Words was a mode of
 * its own until it became what Verses shows with each verse; `?mode=words` reads as Verses with
 * the words on.
 */
export const READER_MODES = [
  { id: "verses", label: "Verses" },
  { id: "reading", label: "Reading" },
] as const;

export type ReaderMode = (typeof READER_MODES)[number]["id"];
/** The old Words mode's id, still read from links and a kept choice: Verses with its words on. */
export const OLD_WORDS_MODE = "words";
export const DEFAULT_MODE: ReaderMode = "verses";

/**
 * The mode last chosen, kept for a year: a sura whose address names no mode opens in it. No page
 * reads it, so each form of a sura is one cached page for everyone: the proxy reads it and sends
 * the address on to the form in that mode (`keptAction`), and the browser checks the page it was
 * given against it (`app/quran/[chapter]/kept-mode.tsx`). Its name and values are a
 * compatibility surface.
 */
export const MODE_COOKIE = "ws.quran.mode";
export const saveMode = (mode: ReaderMode) => {
  // biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is not in every browser the reader serves
  document.cookie = `${MODE_COOKIE}=${mode}; path=/; max-age=31536000; samesite=lax`;
};

/** The cookie's value as the browser holds it. */
const keptValue = () =>
  document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${MODE_COOKIE}=`))
    ?.slice(MODE_COOKIE.length + 1);

/**
 * The layout a kept value asks for: its mode, and whether its words are on, which a kept choice
 * of the old Words mode asks for with Verses. Undefined for no value or one the reader never wrote.
 */
export const keptLayout = (
  value: string | undefined,
): { mode: ReaderMode; words: boolean } | undefined =>
  isReaderMode(value)
    ? { mode: value, words: false }
    : value === OLD_WORDS_MODE
      ? { mode: "verses", words: true }
      : undefined;

/**
 * What a kept choice adds to a sura's address that names no mode, given the layout the address
 * alone would show (or the one on screen); null when that layout is already the choice. A kept
 * choice of the old Words mode is Verses with its words on, which shows only with the Arabic.
 */
export function keptChange(
  kept: { mode: ReaderMode; words: boolean } | undefined,
  shown: { mode: ReaderMode; arabic: boolean; words: boolean },
): { mode?: ReaderMode; words?: true } | null {
  if (!kept) return null;
  const mode = kept.mode !== shown.mode;
  const words = kept.mode === "verses" && kept.words && shown.arabic && !shown.words;
  if (!mode && !words) return null;
  return { ...(mode ? { mode: kept.mode } : {}), ...(words ? { words: true as const } : {}) };
}

/** The mode last chosen, read in the browser; undefined when none was kept. */
export const savedMode = (): ReaderMode | undefined => keptLayout(keptValue())?.mode;

/** The layout last chosen, read in the browser; undefined when none was kept. */
export const savedLayout = () => keptLayout(keptValue());

export const isReaderMode = (value: unknown): value is ReaderMode =>
  READER_MODES.some((m) => m.id === value);

/**
 * What Reading sets beside each paragraph of the translation: the same verses in the Arabic, in
 * its transliteration, or in another translation. Reading keeps this set apart from what Verses
 * shows with each verse, and it starts empty: the Arabic is on with every card, and a set shared
 * with Verses would make every book a parallel text. The ids are wire values in `?with=`.
 */
export type ReadingPair = "arabic" | "translit" | Translation;

/** The order the pairs stand in, whatever order an address names them in. */
const PAIR_ORDER: readonly string[] = ["arabic", "translit", ...Object.keys(TRANSLATIONS)];

const isReadingPair = (value: string): value is ReadingPair =>
  value === "arabic" || value === "translit" || isTranslation(value);

/** A set of pairs in their standing order, each once. */
export const orderedPairs = (pairs: readonly ReadingPair[]): ReadingPair[] =>
  [...new Set(pairs)].sort((a, b) => PAIR_ORDER.indexOf(a) - PAIR_ORDER.indexOf(b));

/**
 * A sheet over the page. Sheets stack: whatever is opened from inside a sheet (a verse, a root,
 * a sura, a document, the chat, Bookmarks, History) rises over it, one of each kind at most, and the address lists them in order from the
 * bottom (`?open=verse:2:255&open=root:rHm:2:255:3&open=chat`), so a shared link rebuilds the stack
 * and the back button lowers the top one. The page beneath keeps its own address around them.
 */
export type Overlay =
  | { kind: "verse"; chapter: number; verse: number }
  | { kind: "root"; root: string; word?: { chapter: number; verse: number; position: number } }
  /** A sura read in place, landing on a verse: `sura:27:40`, or `sura:27` at its top. */
  | { kind: "sura"; chapter: number; verse?: number }
  /** The introduction (0) or an appendix: `document:0`, `document:19`; `document:19:4` lands on its fifth block. */
  | { kind: "document"; number: number; block?: number }
  | { kind: "chat" }
  /** The reader's bookmarks, raised over what is open as the app raises its list: `bookmarks`. */
  | { kind: "bookmarks" }
  /** What the reader has read and searched, raised the same way: `history`. */
  | { kind: "history" };

/** The most sheets over a page: one of each kind. */
export const MAX_SHEETS = 6;

/** A stack with a sheet raised on top; one of its kind already there gives way to it. */
export const raise = (stack: Overlay[], o: Overlay) => [
  ...stack.filter((x) => x.kind !== o.kind),
  o,
];

const overlayFrom = (value: string): Overlay | null => {
  const [kind, ...rest] = value.split(":");
  if (kind === "chat") return { kind: "chat" };
  if (kind === "bookmarks" && rest.length === 0) return { kind: "bookmarks" };
  if (kind === "history" && rest.length === 0) return { kind: "history" };
  if (kind === "document" && (rest.length === 1 || rest.length === 2)) {
    const n = rest[0] === "0" ? 0 : parseAppendix(rest[0] ?? "");
    if (n === null) return null;
    if (rest.length === 1) return { kind: "document", number: n };
    const block = /^\d{1,4}$/.test(rest[1] ?? "") ? Number(rest[1]) : null;
    return block === null ? null : { kind: "document", number: n, block };
  }
  if (kind === "sura" && rest.length === 1) {
    const n = parseChapter(rest[0] ?? "");
    return n ? { kind: "sura", chapter: n } : null;
  }
  // A verse past the sura's end is no sheet: the address never names a verse that does not exist.
  if ((kind === "verse" || kind === "sura") && rest.length === 2) {
    const k = parseVerseKey(`${rest[0]}:${rest[1]}`);
    return k && "verse" in k && hasVerse(k.chapter, k.verse)
      ? { kind, chapter: k.chapter, verse: k.verse }
      : null;
  }
  if (kind === "root" && rest[0]) {
    const root = rootFromSlug(rest[0]);
    if (!root) return null;
    const [c, v, p] = rest.slice(1).map(Number);
    return c !== undefined &&
      v !== undefined &&
      p !== undefined &&
      [c, v, p].every(Number.isInteger)
      ? { kind: "root", root, word: { chapter: c, verse: v, position: p } }
      : { kind: "root", root };
  }
  return null;
};

const overlayText = (o: Overlay) =>
  o.kind === "chat" || o.kind === "bookmarks" || o.kind === "history"
    ? o.kind
    : o.kind === "document"
      ? `document:${o.number}${o.block !== undefined ? `:${o.block}` : ""}`
      : o.kind === "sura"
        ? `sura:${o.chapter}${o.verse ? `:${o.verse}` : ""}`
        : o.kind === "verse"
          ? `verse:${o.chapter}:${o.verse}`
          : `root:${rootSlug(o.root)}${o.word ? `:${o.word.chapter}:${o.word.verse}:${o.word.position}` : ""}`;

/** What a results segment shows by default; the most it may is what search_quran allows. */
export const SEARCH_ROWS = 100;
export { MAX_SEARCH_ROWS };

/** The longest a search may be. Longer input is cut, not refused. */
export const MAX_QUERY = 200;
/** The chat's first message: longer than a search may be, still bounded. */
export const MAX_MESSAGE = 1000;

/** Every parameter a Quran URL reads, as its value. Absent means the default. */
export interface QuranQuery {
  /** The primary language. */
  t?: Translation;
  /** Languages whose verse text follows the primary's. */
  also?: Translation[];
  /** Show the Arabic with each verse; on unless the address turns it off (`arabic=0`). */
  arabic?: boolean;
  /** Show each verse's transliteration beneath it. */
  translit?: boolean;
  /** Show the subtitles before verses; on unless the address turns them off (`subtitles=0`). */
  subtitles?: boolean;
  /** Show each verse's footnotes beneath it; on unless the address turns them off (`notes=0`). */
  notes?: boolean;
  /** Set each verse word by word, each word opening its root. */
  words?: boolean;
  /** Read the sura in the original Arabic, in Reading. */
  original?: boolean;
  /** What Reading sets beside each paragraph: `with=arabic,french`. */
  with?: ReadingPair[];
  /** How a sura is laid out, when the address names it; absent, the mode last chosen. */
  mode?: ReaderMode;
  /** The query on the results page. */
  q?: string;
  /** Rows per result segment; the page shows the closest 100 unless asked for more. */
  n?: number;
  /** The verse a link points at: scrolled to on arrival and marked live. */
  verse?: number;
  /** A block of a document to land on, from a search result. */
  block?: number;
  /** The sheets over the page, bottom first. */
  open?: Overlay[];
  /** The chat's first message, sent once and dropped. */
  ask?: string;
}

export type ParamKey = keyof QuranQuery;
type ParamClass = "setting" | "page" | "landing" | "overlay";

interface Param<T> {
  class: ParamClass;
  /** The longest text read from one value; longer text is cut, not refused. */
  max: number;
  /** A value from the trimmed, bounded, non-empty texts the address has for it; undefined when they mean nothing. */
  parse: (values: string[]) => T | undefined;
  /** The text a value is written as, one per repeat; undefined for the default, which stays out. */
  serialize: (value: T) => string | string[] | undefined;
  /** A page parameter that does not make another tab: more rows of one search are still that search. */
  sameTab?: true;
}

const first =
  <T>(read: (text: string) => T | undefined) =>
  (values: string[]) =>
    values[0] === undefined ? undefined : read(values[0]);

const count = (text: string) => (/^\d+$/.test(text) ? Number(text) : undefined);

/** Everything the reader's URLs carry, in the order a URL writes them. */
export const PARAMS: { [K in ParamKey]-?: Param<NonNullable<QuranQuery[K]>> } = {
  t: {
    class: "setting",
    max: 24,
    parse: first((s) => (isTranslation(s) ? s : undefined)),
    // English alone stays a bare URL, so cached pages match.
    serialize: (t) => (t === DEFAULT_TRANSLATION ? undefined : t),
  },
  also: {
    class: "setting",
    max: 240,
    parse: first((s) => {
      const list = [...new Set(s.split(",").map((p) => p.trim()))].filter(isTranslation);
      return list.length ? list : undefined;
    }),
    serialize: (list) => (list.length ? list.join(",") : undefined),
  },
  arabic: {
    class: "setting",
    max: 1,
    // On by default, so only off is written; a link from before, `arabic=1`, still reads as on.
    parse: first((s) => (s === "0" ? false : s === "1" ? true : undefined)),
    serialize: (on) => (on ? undefined : "0"),
  },
  translit: {
    class: "setting",
    max: 1,
    parse: first((s) => (s === "1" ? true : undefined)),
    serialize: (on) => (on ? "1" : undefined),
  },
  // On by default, as the Arabic is, so only off is written.
  subtitles: {
    class: "setting",
    max: 1,
    parse: first((s) => (s === "0" ? false : undefined)),
    serialize: (on) => (on ? undefined : "0"),
  },
  notes: {
    class: "setting",
    max: 1,
    parse: first((s) => (s === "0" ? false : undefined)),
    serialize: (on) => (on ? undefined : "0"),
  },
  words: {
    class: "setting",
    max: 1,
    parse: first((s) => (s === "1" ? true : undefined)),
    serialize: (on) => (on ? "1" : undefined),
  },
  original: {
    class: "setting",
    max: 1,
    parse: first((s) => (s === "1" ? true : undefined)),
    serialize: (on) => (on ? "1" : undefined),
  },
  with: {
    class: "setting",
    max: 240,
    parse: first((s) => {
      const list = orderedPairs(
        s
          .split(",")
          .map((p) => p.trim())
          .filter(isReadingPair),
      );
      return list.length ? list : undefined;
    }),
    serialize: (list) => (list.length ? orderedPairs(list).join(",") : undefined),
  },
  mode: {
    class: "setting",
    max: 8,
    // A mode the address names stays, the default included: without one a sura opens in the mode
    // last chosen (MODE_COOKIE), so leaving the default out would not mean the default. The old
    // Words mode is Verses (its words are turned on in `quranQuery`).
    parse: first((s) => (isReaderMode(s) ? s : s === OLD_WORDS_MODE ? "verses" : undefined)),
    serialize: (m) => m,
  },
  q: {
    class: "page",
    max: MAX_QUERY,
    parse: first((s) => {
      const words = s.split(/\s+/).filter(Boolean);
      // A list of references is whole or nothing: cutting it at a word would point at another verse.
      return parseVerseRefs(s) || words.length <= MAX_SEARCH_WORDS
        ? s
        : words.slice(0, MAX_SEARCH_WORDS).join(" ");
    }),
    serialize: (q) => q || undefined,
  },
  n: {
    class: "page",
    max: 3,
    sameTab: true,
    parse: first((s) => {
      const n = count(s);
      return n === undefined ? undefined : Math.min(Math.max(n, 1), MAX_SEARCH_ROWS);
    }),
    serialize: String,
  },
  verse: {
    class: "landing",
    max: 4,
    parse: first((s) => {
      const v = Number.parseInt(s, 10);
      return Number.isFinite(v) ? v : undefined;
    }),
    serialize: String,
  },
  block: { class: "landing", max: 5, parse: first(count), serialize: String },
  open: {
    class: "overlay",
    max: 48,
    // Read as `raise` writes: one of each kind, a later one taking the earlier's place on top.
    parse: (values) => {
      let out: Overlay[] = [];
      for (const v of values) {
        const o = overlayFrom(v);
        if (o) out = raise(out, o);
      }
      return out.length ? out.slice(-MAX_SHEETS) : undefined;
    },
    serialize: (stack) => stack.map(overlayText),
  },
  ask: {
    class: "landing",
    max: MAX_MESSAGE,
    parse: first((s) => s),
    serialize: (text) => text || undefined,
  },
};

const KEYS = Object.keys(PARAMS) as ParamKey[];

/** The parameters of these classes, in table order. */
export const keysOf = (...classes: ParamClass[]) =>
  KEYS.filter((k) => classes.includes(PARAMS[k].class));

/**
 * One reading of an address's parameters, for a page and its metadata alike, or for the frame
 * reading the address bar. A repeated parameter counts once (the first) unless its row says it
 * repeats; every text is trimmed and bounded; anything unknown or meaningless is dropped. Every
 * Quran page reads its URL through here, so no page sees an array or a novel.
 */
export function quranQuery(source: RawQuery | URLSearchParams): QuranQuery {
  const texts = (k: string): string[] => {
    const v = source instanceof URLSearchParams ? source.getAll(k) : source[k];
    return (Array.isArray(v) ? v : v === undefined ? [] : [v]).flatMap((s) => {
      const t = s
        .trim()
        .slice(0, PARAMS[k as ParamKey].max)
        .trim();
      return t ? [t] : [];
    });
  };
  const out: Record<string, unknown> = {};
  for (const k of KEYS) {
    const all = texts(k);
    // Only the stack of sheets reads every repeat. Any other key reads the first value that means
    // something to the reader, so a page's own value under the same key (a recording's moment,
    // `t=1234`) stands beside the reader's (`t=french`) rather than hiding it.
    const value =
      k === "open"
        ? PARAMS.open.parse(all)
        : all.reduce<unknown>((found, text) => found ?? PARAMS[k].parse([text]), undefined);
    if (value !== undefined) out[k] = value;
  }
  // A link to the old Words mode is Verses word by word.
  if (texts("mode")[0] === OLD_WORDS_MODE) out.words = true;
  return out as QuranQuery;
}

/** Whether a value under a key is the reader's: one the key's row reads as meaning something. */
export const readersValue = (k: ParamKey, text: string) => {
  const t = text.trim().slice(0, PARAMS[k].max).trim();
  return t !== "" && PARAMS[k].parse([t]) !== undefined;
};

/**
 * A query without the reader's values under these keys, in its own order otherwise; a page's own
 * values under them stay where they were.
 */
export function dropReaders(q: URLSearchParams, keys: readonly ParamKey[]) {
  const drop = new Set<string>(keys);
  const kept = [...q].filter(([k, v]) => !(drop.has(k) && readersValue(k as ParamKey, v)));
  for (const k of new Set(q.keys())) q.delete(k);
  for (const [k, v] of kept) q.append(k, v);
  return q;
}

/**
 * Writes values into a query, in table order after anything already there. A value at its
 * default is left out, and a key written replaces the reader's value the query had for it. A
 * page's own value under the same key, which the reader does not read (a recording's moment under
 * `t`), stays.
 */
export function writeParams(values: QuranQuery, into = new URLSearchParams()) {
  for (const k of KEYS) {
    const value = values[k];
    if (value === undefined) continue;
    dropReaders(into, [k]);
    const text = (PARAMS[k].serialize as (v: typeof value) => string | string[] | undefined)(value);
    for (const t of text === undefined ? [] : Array.isArray(text) ? text : [text])
      into.append(k, t);
  }
  return into;
}

/** A path and a query as one address; no `?` when the query is empty. */
export const withQuery = (path: string, q: URLSearchParams) => {
  const s = q.toString();
  return `${path}${s ? `?${s}` : ""}`;
};

/** How the reader reads, the same on every page. */
export interface Settings {
  primary: Translation;
  also: Translation[];
  /** Show the Arabic with each verse. On unless the URL turns it off. */
  arabic: boolean;
  /** Show each verse's transliteration beneath it, as a reading aid to the Arabic. Off unless asked. */
  translit: boolean;
  /** Show the subtitles that stand before verses, in Verses. On unless the URL turns them off. */
  subtitles: boolean;
  /** Show each verse's footnotes beneath its card, in Verses. On unless the URL turns them off. */
  notes: boolean;
  /** Set each verse's Arabic word by word, each word over its meaning. Off unless asked; only with the Arabic on. */
  words: boolean;
  /** Read the sura in the original Arabic rather than the translation, in Reading. Off unless asked. */
  original: boolean;
  /** What Reading sets beside each paragraph of the translation. None unless asked. */
  pairs: ReadingPair[];
  /**
   * How a sura is laid out; when absent, the mode last chosen (MODE_COOKIE), else DEFAULT_MODE
   * (Verses). It rides along on every reader URL, so a search or a document opened from a sura
   * read word by word comes back to it word by word.
   */
  mode?: ReaderMode | undefined;
}

/** The settings an address asks for. An appended language that is the primary is dropped. */
export function settingsFrom(query: QuranQuery): Settings {
  const primary = query.t ?? DEFAULT_TRANSLATION;
  return {
    primary,
    also: (query.also ?? []).filter((t) => t !== primary),
    arabic: query.arabic !== false,
    translit: query.translit === true,
    subtitles: query.subtitles !== false,
    notes: query.notes !== false,
    words: query.words === true,
    original: query.original === true,
    pairs: (query.with ?? []).filter((p) => p !== primary),
    ...(query.mode ? { mode: query.mode } : {}),
  };
}

/** The settings as parameters, into a query; defaults stay out. */
export const settingsParams = (
  { primary, also, arabic, translit, subtitles, notes, words, original, pairs, mode }: Settings,
  into = new URLSearchParams(),
) =>
  writeParams(
    {
      t: primary,
      also,
      arabic,
      translit,
      subtitles,
      notes,
      words,
      original,
      with: pairs,
      ...(mode ? { mode } : {}),
    },
    into,
  );

/** The rows a results page asks for. */
export const rowsFrom = (query: QuranQuery) => query.n ?? SEARCH_ROWS;

/** Two addresses of one page, whatever sheet is over it or verse it landed on. */
export function samePage(a: URL, b: URL) {
  const skip = new Set<string>(keysOf("landing", "overlay"));
  const key = (u: URL) =>
    [...u.searchParams]
      .filter(([k]) => !skip.has(k))
      .map(([k, v]) => `${k}=${v}`)
      .sort()
      .join("&");
  return a.pathname === b.pathname && key(a) === key(b);
}

/** The translations Reading sets beside the primary, in their standing order. */
export const pairTranslations = (pairs: readonly ReadingPair[]): Translation[] =>
  pairs.filter(isTranslation);

/**
 * Whether Reading sets anything beside its paragraphs: some pair chosen, and the translation
 * being read. The book in the original Arabic stands alone.
 */
export const readsPaired = (s: { pairs: readonly ReadingPair[]; original: boolean }) =>
  s.pairs.length > 0 && !s.original;

/**
 * The translations a sura is read in besides the primary, by its layout: the ones Verses shows
 * with each verse, or the ones Reading sets beside each paragraph.
 */
export const translationsBeside = (
  s: { also: Translation[]; pairs: readonly ReadingPair[]; original: boolean },
  mode: ReaderMode,
): Translation[] =>
  mode === "reading" ? (readsPaired(s) ? pairTranslations(s.pairs) : []) : s.also;

/**
 * The settings with a translation added to the ones a sura is read in besides the primary, or
 * taken from them, by its layout: Verses' set, or what Reading sets beside each paragraph.
 */
export const toggleBeside = <S extends Pick<Settings, "also" | "pairs">>(
  s: S,
  id: Translation,
  mode: ReaderMode,
): S =>
  mode === "reading"
    ? { ...s, pairs: s.pairs.includes(id) ? s.pairs.filter((p) => p !== id) : [...s.pairs, id] }
    : { ...s, also: s.also.includes(id) ? s.also.filter((t) => t !== id) : [...s.also, id] };

/**
 * The settings with one place among the translations a sura is read in besides the primary set
 * anew, by its layout: another language in it, one more at the end (the place after the last),
 * or with `null` the place given up. A language stands once, in the place last given it.
 */
export const placeBeside = <S extends Pick<Settings, "also" | "pairs">>(
  s: S,
  at: number,
  id: Translation | null,
  mode: ReaderMode,
): S => {
  const now = mode === "reading" ? pairTranslations(s.pairs) : s.also;
  const next = now.flatMap((t, i) => (i === at ? (id ? [id] : []) : t === id ? [] : [t]));
  if (id && at >= now.length) next.push(id);
  return mode === "reading"
    ? { ...s, pairs: [...s.pairs.filter((p) => !isTranslation(p)), ...next] }
    : { ...s, also: next };
};
