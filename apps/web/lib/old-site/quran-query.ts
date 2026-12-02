// The old reader's query in the path, one of the old site's addresses (`redirects.ts` here says
// what this folder is).
import { hasVerse, isRange, parseChapter, parseVerseKey } from "@ws/quran";
import { plainState, searchHref, suraHref, verseHref } from "../reader/href.ts";

/** The old site's pages under `/quran` with no home here, which stay a 404 rather than a search. */
const RETIRED = new Set(["games"]);

/**
 * Where the old reader's query in the path lands: one verse (`2:255`, or `2 255` with a space) in
 * its sura, the sura alone when it has no such verse; a range or a list of references
 * (`2:255-257`, `1:4,2:45`) and any words (`god alone`) as a search, which shows passages for
 * references. Null for a number that names no sura, which stays a 404.
 */
export function oldQuranAddress(segment: string): string | null {
  let text: string;
  try {
    text = decodeURIComponent(segment).trim();
  } catch {
    return null;
  }
  if (!text || /^\d+$/.test(text) || RETIRED.has(text.toLowerCase())) return null;
  const query = text.replace(/^(\d{1,3})\s+(\d{1,3}(?:-\d{1,3})?)$/, "$1:$2");
  const key = parseVerseKey(query);
  if (key && !isRange(key)) {
    return hasVerse(key.chapter, key.verse)
      ? verseHref(plainState, key.chapter, key.verse)
      : suraHref(plainState, key.chapter);
  }
  return searchHref(plainState, query);
}

/**
 * Where the old reader's verse as two segments lands (`/quran/2/255`): the verse in its sura, the
 * sura alone when it has no such verse, as the query in one segment does. A number that names no
 * sura goes to its own address, which is the reader's 404. Null for anything but two numbers.
 */
export function oldVerseAddress(chapter: string, verse: string): string | null {
  if (!/^\d{1,3}$/.test(chapter) || !/^\d{1,3}$/.test(verse)) return null;
  const n = parseChapter(chapter);
  if (!n) return `/quran/${Number(chapter)}`;
  return hasVerse(n, Number(verse))
    ? verseHref(plainState, n, Number(verse))
    : suraHref(plainState, n);
}
