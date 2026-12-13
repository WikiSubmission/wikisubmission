import { MATCH_CLOSE, MATCH_OPEN } from "@ws/db/contract";
import {
  FOOTNOTE_MARK,
  formatRef,
  quoteVerse,
  type Translation,
  type Verse,
  type VerseKey,
  type VerseRange,
} from "@ws/quran";
import { starredNote } from "@ws/reader/book";
import { askAbout } from "./href.ts";
import { pairTranslations, type ReadingPair, readsPaired } from "./params.ts";

/** A verse chosen in a sheet: its key, and the verse as Copy takes it (`verseCopy`), key first. */
export interface ChosenVerse {
  key: string;
  text: string;
}

const parts = (key: string) => key.split(":").map(Number) as [number, number];

/** The verses in the book's order, whatever order they were chosen in. */
function inBookOrder<T extends { key: string }>(verses: T[]): T[] {
  return [...verses].sort((a, b) => {
    const [ac, av] = parts(a.key);
    const [bc, bv] = parts(b.key);
    return ac - bc || av - bv;
  });
}

/** A verse's words as a reader copies them: no footnote marks, no search marks. */
export const plainWords = (text: string) =>
  text.split(FOOTNOTE_MARK).join("").split(MATCH_OPEN).join("").split(MATCH_CLOSE).join("").trim();

/** What a copied verse carries besides its words: what the reader has on with each verse. */
export interface CopyShown {
  arabic: boolean;
  also: readonly Translation[];
  translit: boolean;
  subtitles: boolean;
  notes: boolean;
}

/**
 * A verse as Copy, Share and Text take it, as the app's Copy does: its parts in the book's order,
 * a blank line between each, so a pasted verse reads as its parts: the subtitle that begins at it,
 * the verse in the primary language with its key first (`quoteVerse`), the Arabic, the other
 * translations, the transliteration, then its footnotes as the book prints them, each where the
 * reader has it on. Marks are left out.
 */
export function verseCopy(
  v: Pick<Verse, "key" | "plain" | "footnotes"> & {
    arabic?: string | undefined;
    transliterated?: string | undefined;
    subtitle?: string | undefined;
    alternates?: Verse["alternates"] | undefined;
  },
  shown: CopyShown,
): string {
  const parts = [
    shown.subtitles ? v.subtitle : undefined,
    quoteVerse(v.key, plainWords(v.plain)),
    shown.arabic ? v.arabic : undefined,
    ...(v.alternates ?? [])
      .filter((a) => shown.also.includes(a.translation))
      .map((a) => plainWords(a.text)),
    shown.translit ? v.transliterated : undefined,
    ...(shown.notes ? v.footnotes.map((note) => `*${v.key} ${starredNote(plainWords(note))}`) : []),
  ];
  return parts.filter((p): p is string => Boolean(p?.trim())).join("\n\n");
}

/**
 * What a copied verse carries in Reading: the texts set beside the book, its subtitle and its
 * notes. The book in the original Arabic stands alone, so its copy is the verse and those two.
 */
export const readingShown = (s: {
  subtitles: boolean;
  notes: boolean;
  pairs: readonly ReadingPair[];
  original: boolean;
}): CopyShown => {
  const pairs = readsPaired(s) ? s.pairs : [];
  return {
    arabic: pairs.includes("arabic"),
    also: pairTranslations(pairs),
    translit: pairs.includes("translit"),
    subtitles: s.subtitles,
    notes: s.notes,
  };
};

/**
 * The chosen verses as one text for Copy, Share and Text: each as a single verse is copied
 * (`verseCopy`), in the book's order, a blank line between, as the app joins them.
 */
export const selectionText = (verses: ChosenVerse[]) =>
  inBookOrder(verses)
    .map((v) => v.text)
    .join("\n\n");

/** The keys as references, a run of neighbors in one sura as a range: 2:255-257, 3:7. */
export function selectionRefs(keys: string[]): string[] {
  const refs: Array<VerseKey | VerseRange> = [];
  for (const { key } of inBookOrder(keys.map((key) => ({ key })))) {
    const [chapter, verse] = parts(key);
    const last = refs.at(-1);
    const end = last ? ("to" in last ? last.to : last.verse) : -1;
    if (last && last.chapter === chapter && verse === end + 1) {
      refs[refs.length - 1] = { chapter, from: "from" in last ? last.from : last.verse, to: verse };
    } else if (!(last && last.chapter === chapter && verse === end)) {
      refs.push({ chapter, verse });
    }
  }
  return refs.map(formatRef);
}

/** What the chat is asked about the chosen verses; one verse is asked about as its card asks. */
export function selectionQuestion(keys: string[]): string {
  const refs = selectionRefs(keys);
  if (refs.length === 1 && keys.length === 1) return askAbout(refs[0] ?? "");
  const named =
    refs.length < 3 ? refs.join(" and ") : `${refs.slice(0, -1).join(", ")}, and ${refs.at(-1)}`;
  return `Explain verses ${named}.`;
}
