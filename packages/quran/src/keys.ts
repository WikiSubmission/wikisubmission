export interface VerseKey {
  chapter: number;
  verse: number;
}

export interface VerseRange {
  chapter: number;
  from: number;
  to: number;
}

export const CHAPTER_COUNT = 114;

/** How many verses each sura has, by sura number from 1. */
export const VERSE_COUNTS: readonly number[] = [
  7, 286, 200, 176, 120, 165, 206, 75, 127, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112,
  78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37,
  35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52,
  44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8,
  8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6,
];

export const APPENDIX_COUNT = 38;

export const verseCount = (chapter: number) => VERSE_COUNTS[chapter - 1] ?? 0;

/** Whether the sura has this verse: 9:128 and 1:8 are well formed and are not verses. */
export const hasVerse = (chapter: number, verse: number) =>
  chapter >= 1 && chapter <= CHAPTER_COUNT && verse >= 1 && verse <= verseCount(chapter);

/** Whether every verse a key or a range names is one the sura has. */
export const inSura = (k: VerseKey | VerseRange) =>
  isRange(k)
    ? hasVerse(k.chapter, k.from) && hasVerse(k.chapter, k.to)
    : hasVerse(k.chapter, k.verse);

/**
 * "2:255" or "2:255-260", with a colon, a dot or a space between sura and verse ("97 5", as the
 * old site read it). Anything else is not a key. The sura's length is not checked: a key
 * past its end still names the sura, which the reader opens or says has no such verse. `inSura`
 * is the check for a key that must name verses that exist.
 */
export function parseVerseKey(input: string): VerseKey | VerseRange | null {
  const m = /^\s*(\d{1,3})(?:\s*[:.]\s*|\s+)(\d{1,3})(?:\s*-\s*(\d{1,3}))?\s*$/.exec(input);
  if (!m) return null;
  const chapter = Number(m[1]);
  const from = Number(m[2]);
  if (chapter < 1 || chapter > CHAPTER_COUNT || from < 1) return null;
  if (m[3]) {
    const to = Number(m[3]);
    return to >= from ? { chapter, from, to } : null;
  }
  return { chapter, verse: from };
}

/** A bare chapter number, "36", is a chapter reference. */
export function parseChapter(input: string): number | null {
  const m = /^\s*(\d{1,3})\s*$/.exec(input);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= CHAPTER_COUNT ? n : null;
}

/**
 * An appendix number from a path, "12". Digits only, so "1e1" and "0x10" are not a second
 * address for the same page. Whether the appendix exists is the database's to say.
 */
export function parseAppendix(input: string): number | null {
  const m = /^\s*(\d{1,3})\s*$/.exec(input);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 ? n : null;
}

export const isRange = (k: VerseKey | VerseRange): k is VerseRange => "from" in k;

/** The most references one list may hold. */
export const MAX_REFS = 20;

/**
 * A list of references, "2:3, 8:4-5, 9:21", as keys and ranges in the order given. Null unless
 * every part is a reference, so plain words never read as a list, and null past MAX_REFS parts,
 * so a URL cannot ask for the whole book as passages.
 */
export function parseVerseRefs(input: string): Array<VerseKey | VerseRange> | null {
  const parts = input
    .split(/[,;]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (!parts.length || parts.length > MAX_REFS) return null;
  const out: Array<VerseKey | VerseRange> = [];
  for (const part of parts) {
    const k = parseVerseKey(part);
    if (!k) return null;
    out.push(k);
  }
  return out;
}

/** "2:3" or "8:4-5". */
export const formatRef = (k: VerseKey | VerseRange) =>
  isRange(k) ? `${k.chapter}:${k.from}-${k.to}` : `${k.chapter}:${k.verse}`;

export const formatKey = (chapter: number, verse: number) => `${chapter}:${verse}`;

/** The character the database uses to mark where a footnote attaches in verse text. */
export const FOOTNOTE_MARK = "±";

/**
 * Footnote text in the database starts with the mark and the verse key ("±1:1 The first
 * verse..."). Presentation shows an asterisk and the key, so only the raw mark is removed.
 */
export const stripSentinels = (s: string) =>
  s
    .replace(new RegExp(FOOTNOTE_MARK, "g"), "")
    .replace(/^\s*\d{1,3}:\d{1,3}(?:-\d{1,3})?\s*/, "")
    .trim();

/** What joins the verses of a note's head: "&", a comma, or "and", and a mark before the next. */
const HEAD_JOIN = String.raw`\s*(?:&|,|\band\b)\s*${FOOTNOTE_MARK}*\s*`;

/**
 * A note's head, at the start of the text or of a paragraph: "±16:30-32", "±11:40 & 44",
 * "±15:1 & ±15:9". A key later in the line is a citation, not a head.
 */
const NOTE_HEAD = new RegExp(
  String.raw`(?:^|\n)\s*${FOOTNOTE_MARK}+\s*(\d{1,3}):(\d{1,3}(?:\s*-\s*\d{1,3})?(?:${HEAD_JOIN}(?:\d{1,3}:)?\d{1,3}(?:\s*-\s*\d{1,3})?)*)`,
  "g",
);

/**
 * The verses of its own sura a footnote speaks to, from the heads its notes open with. A row is
 * stored once, under one verse, so a note on several verses is found from the others this way.
 * Read the English text: the translations write the heads in their own digits and words.
 */
export function footnoteVerses(text: string, chapter: number): number[] {
  const out = new Set<number>();
  for (const m of text.matchAll(NOTE_HEAD)) {
    let sura = Number(m[1]);
    for (const part of (m[2] ?? "").split(new RegExp(HEAD_JOIN))) {
      const [named, verses] = part.includes(":") ? part.split(":") : [String(sura), part];
      sura = Number(named);
      const [from = 0, to = from] = (verses ?? "").split("-").map((n) => Number(n.trim()));
      if (sura !== chapter) continue;
      for (let v = from; v <= to; v++) if (hasVerse(chapter, v)) out.add(v);
    }
  }
  return [...out].sort((a, b) => a - b);
}

/** Verse text without the mark, for search results and sharing. */
export const plainText = (s: string) => s.replace(new RegExp(FOOTNOTE_MARK, "g"), "").trim();

export const hasFootnoteMark = (s: string) => s.includes(FOOTNOTE_MARK);

/**
 * A verse quoted with its key, as the site sets one everywhere it hands a verse on (a copy, a
 * page's description, a notification, an email): the key in brackets, then the words.
 * "[2:5] These are guided by their Lord; these are the winners."
 */
export const quoteVerse = (key: string, text: string) => `[${key}] ${text}`;
