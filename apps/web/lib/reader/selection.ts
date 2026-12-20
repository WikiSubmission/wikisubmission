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

/**
 * What is chosen in a sheet: a verse, by its key, with the verse as Copy takes it (`verseCopy`),
 * key first; or, among a search's results, a verse's subtitle or footnote, where it stands in the
 * book, or any other passage found (the introduction, an appendix, a recording, a book), by its
 * title (`chosenSubtitle`, `chosenFootnote`, `chosenPassage`).
 */
export interface ChosenItem {
  /** One identity for each thing chosen: a verse's own key, else the part and what it is. */
  key: string;
  /** Its words as Copy takes them. */
  text: string;
  /** What it is, where it is not a verse. */
  part?: "subtitle" | "footnote" | "passage";
  /** The verse a subtitle or footnote stands at. */
  verse?: string;
  /** What a question names it, where it is not a verse. */
  name?: string;
}

/** A subtitle found, as it begins at its verse; a verse may begin more than one. */
export const chosenSubtitle = (verse: string, words: string): ChosenItem => ({
  key: `subtitle ${verse} ${words}`,
  text: words,
  part: "subtitle",
  verse,
  name: `the subtitle at ${verse}`,
});

/** A footnote found, as the book prints it; a verse may carry more than one. */
export const chosenFootnote = (verse: string, words: string): ChosenItem => ({
  key: `footnote ${verse} ${words}`,
  text: `*${verse} ${words}`,
  part: "footnote",
  verse,
  name: `the footnote to ${verse}`,
});

/** Any other passage found: its title, then its words, as its Copy takes them. */
export const chosenPassage = (id: string, title: string, words: string): ChosenItem => ({
  key: `passage ${id}`,
  text: words ? `${title}\n\n${words}` : title,
  part: "passage",
  name: title,
});

/** Whether what is chosen is a verse itself. */
export const isVerse = (item: ChosenItem) => item.part === undefined;

const parts = (key: string) => key.split(":").map(Number) as [number, number];

/** A verse's parts as the book prints them: the subtitle before it, its footnotes after. */
const partOrder = (i: ChosenItem) => (i.part === "subtitle" ? 0 : i.part === "footnote" ? 2 : 1);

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
 * the verse in the primary language with its key first (`quoteVerse`), the other translations,
 * the Arabic, the transliteration, then its footnotes as the book prints them, each where the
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
    ...(v.alternates ?? [])
      .filter((a) => shown.also.includes(a.translation))
      .map((a) => plainWords(a.text)),
    shown.arabic ? v.arabic : undefined,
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
 * What is chosen as one text for Copy, Share and Text, a blank line between each, as the app joins
 * them: the book's own first, in its order whatever the order they were chosen in, each verse as
 * a single verse is copied (`verseCopy`) with a subtitle chosen before it and a footnote after;
 * then every other passage in the order it was chosen.
 */
export function selectionText(items: ChosenItem[]): string {
  const book = items
    .filter((i) => i.part !== "passage")
    .map((i) => ({ ...i, at: i.verse ?? i.key }))
    .sort((a, b) => {
      const [ac, av] = parts(a.at);
      const [bc, bv] = parts(b.at);
      return ac - bc || av - bv || partOrder(a) - partOrder(b);
    });
  const others = items.filter((i) => i.part === "passage");
  return [...book, ...others].map((i) => i.text).join("\n\n");
}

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

/** "a", "a and b", "a, b, and c". */
const listed = (names: string[]) =>
  names.length < 3 ? names.join(" and ") : `${names.slice(0, -1).join(", ")}, and ${names.at(-1)}`;

/**
 * What the chat is asked about what is chosen: one verse as its card asks, several verses by
 * their references, and with anything else every one named, the book's own first ("Explain verse
 * 2:255, the footnote to 2:255, and Appendix 1, ...").
 */
export function selectionQuestion(items: ChosenItem[]): string {
  const keys = items.filter(isVerse).map((i) => i.key);
  const refs = selectionRefs(keys);
  if (keys.length === items.length) {
    if (refs.length === 1 && keys.length === 1) return askAbout(refs[0] ?? "");
    return `Explain verses ${listed(refs)}.`;
  }
  const verses = refs.length ? [`${keys.length === 1 ? "verse" : "verses"} ${listed(refs)}`] : [];
  const book = items
    .filter((i) => i.part === "subtitle" || i.part === "footnote")
    .sort((a, b) => {
      const [ac, av] = parts(a.verse ?? "");
      const [bc, bv] = parts(b.verse ?? "");
      return ac - bc || av - bv;
    });
  const others = items.filter((i) => i.part === "passage");
  return `Explain ${listed([...verses, ...[...book, ...others].map((i) => i.name ?? i.key)])}.`;
}
