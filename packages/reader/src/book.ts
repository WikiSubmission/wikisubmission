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
}

/** A line set apart: the work's title, the Basmalah, or a subtitle opening a section. */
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
