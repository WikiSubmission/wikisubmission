/*
 * The book's blocks: what a work is set from, in the scroll (`BookFlow`). A sura is its title, its
 * Basmalah, its subtitles and its verses, in order.
 */

/** A verse in the book: its text with footnote marks where its notes attach, one note per mark. */
export interface BookVerse {
  kind: "verse";
  /** The verse key, which is also its id on the page. */
  id: string;
  number: number | string;
  text: string;
  notes: string[];
  live?: boolean | undefined;
  /** Where its number goes: the verse's own sheet. */
  href?: string | undefined;
  /** The verse in each text set beside the book's (`BookPair`), by the pair's id. */
  pairs?: Readonly<Record<string, string>> | undefined;
}

/**
 * A text set beside each paragraph of the book: the same verses in the original, in its
 * transliteration or in another translation. Where two columns face (a wide page) the book's own
 * text and the pairs on its side stand in the first, the pairs across in the second; in one
 * column they follow the paragraph in order.
 */
export interface BookPair {
  id: string;
  /** The face it is set in: the Arabic's, or the voice the book reads in. */
  face: "arabic" | "voice";
  dir: "ltr" | "rtl";
  lang: string;
  /** The column it stands in where two face: the book's own, or the one across. */
  side: "own" | "across";
  /** A reading aid rather than a text of its own (a transliteration): set in the secondary ink. */
  aid?: boolean | undefined;
}

/** The attribute a paired verse names its verse by, the verse's id on the page. */
export const PAIR_OF = "data-pair-of";

/**
 * A verse's counterparts in the texts set beside the book: marked as it is (hovered, chosen,
 * recited), so the eye finds the same verse in each.
 */
export const pairsOf = (verse: Element): Element[] => {
  const flow = verse.closest(".book-flow");
  return flow && verse.id
    ? [...flow.querySelectorAll(`[${PAIR_OF}="${CSS.escape(verse.id)}"]`)]
    : [];
};

/** Sets or clears a mark on a verse and on its counterparts. */
export function markVerse(verse: Element, mark: string, on: boolean) {
  for (const el of [verse, ...pairsOf(verse)]) {
    if (on) el.setAttribute(mark, "");
    else el.removeAttribute(mark);
  }
}

/**
 * A line set apart: the work's title, the Basmalah, or a subtitle opening a section. A heading
 * with no text still opens its section, a new paragraph with nothing drawn above it, for a reader
 * who has the subtitles off.
 */
interface BookLine {
  kind: "title" | "opening" | "heading";
  id: string;
  text: string;
  /** A title's name after its number, in the secondary ink; or the Basmalah's glyph beneath it. */
  sub?: string | undefined;
}

export type BookBlock = BookVerse | BookLine;

/** The sura a verse's id names: "2:255" is sura 2. */
export const chapterOf = (id: string) => Number(id.split(":")[0]) || 0;

/**
 * A footnote's later notes marked as the book marks each: where a verse's footnote holds a second
 * note, a paragraph opening on a verse's key ("2:3 When God uses..."), it takes its asterisk too,
 * as the first does before the verse's key.
 */
export const starredNote = (text: string) => text.replace(/\n(\d{1,3}:\d{1,3}\b)/g, "\n*$1");

/**
 * The letter a work's opening is set on as a drop initial, with any quote before it: the book's
 * first verse, a document's first paragraph. Only a cased script drops a letter; Arabic and its
 * kin join theirs, so they open plain.
 */
const INITIAL = /^[\p{Pi}\p{Ps}"']*[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}]/u;
export const splitInitial = (text: string): [string, string] | null => {
  const m = INITIAL.exec(text);
  return m ? [m[0], text.slice(m[0].length)] : null;
};
