import { isRange, parseChapter, parseVerseKey } from "@ws/quran";
import type { SearchSuggestion } from "../search/types";
import {
  type AppendixSummary,
  appendixHref,
  type ChapterSummary,
  chapterOfState,
  DOCUMENTS,
  introductionHref,
  type ReaderState,
  searchHref,
  suraHref,
  verseHref,
} from "./href.ts";

const MAX_SUGGESTIONS = 8;

/**
 * Reads a query as it is typed and offers what it could mean: a sura number opens that sura (and,
 * inside a sura, that verse of it; past the last sura's number, only the verse), a verse key opens
 * the verse or its sura, words search the Quran or within the current sura, and suras,
 * appendices and the introduction whose names match are listed. The first suggestion is what
 * Enter chooses.
 */
export function suggestionsFor(
  raw: string,
  state: ReaderState,
  chapters: ChapterSummary[],
  appendices: AppendixSummary[] = [],
): SearchSuggestion[] {
  const q = raw.trim();
  if (!q) return [];
  const here = chapterOfState(state);
  const byNumber = (n: number) => chapters.find((c) => c.number === n);
  const openSura = (n: number): SearchSuggestion | null => {
    const c = byNumber(n);
    return c
      ? {
          id: `sura-${n}`,
          label: c.title,
          meta: `Sura ${n}`,
          kind: "sura",
          href: suraHref(state, n),
        }
      : null;
  };
  const openVerse = (chapter: number, from: number, to = from): SearchSuggestion | null => {
    const c = byNumber(chapter);
    if (!c || to > c.verses) return null;
    return {
      id: `verse-${chapter}-${from}-${to}`,
      label: `Verse ${chapter}:${to > from ? `${from}-${to}` : from}`,
      meta: c.title,
      kind: "verse",
      href: verseHref(state, chapter, from),
    };
  };
  const openAppendix = (a: AppendixSummary): SearchSuggestion => ({
    id: `appendix-${a.number}`,
    label: a.title,
    meta: `Appendix ${a.number}`,
    kind: "document",
    href: appendixHref(state, a.number),
  });
  const keep = (list: Array<SearchSuggestion | null>) =>
    list.filter((s): s is SearchSuggestion => s !== null).slice(0, MAX_SUGGESTIONS);

  const key = parseVerseKey(q);
  if (key) {
    return keep([
      isRange(key) ? openVerse(key.chapter, key.from, key.to) : openVerse(key.chapter, key.verse),
      openSura(key.chapter),
    ]);
  }
  // A number is a sura and, inside a sura, that verse of it. "255" in Sura 2 is its verse alone,
  // as the field's prompt there promises; a number neither names searches the text.
  const n = /^\d{1,3}$/.test(q) ? Number(q) : 0;
  if (n >= 1) {
    const named = keep([parseChapter(q) ? openSura(n) : null, here ? openVerse(here, n) : null]);
    if (named.length) return named;
  }
  const numbered = q.match(/^appendix\s*(\d{1,2})$/i);
  if (numbered) {
    const a = appendices.find((x) => x.number === Number(numbered[1]));
    if (a) return [openAppendix(a)];
  }

  const needle = q.toLowerCase();
  const out: Array<SearchSuggestion | null> = [
    { id: "search", label: q, meta: "In Quran", kind: "search", href: searchHref(state, q) },
  ];
  if (here) {
    out.push({
      id: "here",
      label: q,
      meta: `In Sura ${here}`,
      kind: "search",
      href: searchHref(state, q, here),
    });
  }
  for (const c of chapters) {
    if (c.title.toLowerCase().includes(needle) || c.transliterated.toLowerCase().includes(needle))
      out.push(openSura(c.number));
  }
  if (needle.length >= 3) {
    if (DOCUMENTS.introduction.toLowerCase().startsWith(needle))
      out.push({
        id: "introduction",
        label: DOCUMENTS.introduction,
        meta: "Learn more",
        kind: "document",
        href: introductionHref(state),
      });
    for (const a of appendices) {
      if (a.title.toLowerCase().includes(needle)) out.push(openAppendix(a));
    }
  }
  return keep(out);
}
