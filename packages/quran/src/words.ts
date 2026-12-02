import type { Returns } from "@ws/db";
import { formatKey } from "./keys.ts";

type ChapterWordsRow = Returns<"quran_chapter_words">[number];
type RootRow = Returns<"quran_root">[number];
type RootVerseRow = Returns<"quran_root_verses">[number];

/** One word of a verse, as the word by word data gives it. */
export interface Word {
  /** Its place in the verse, from 1. */
  position: number;
  arabic: string;
  transliterated: string;
  /** The English gloss, without the sentence's punctuation: "(of) God". */
  gloss: string;
  /** The root's letters as the data spells them, "ر ح م", or null for a word without one. */
  root: string | null;
  /** The root's first senses, for a glance: "to love; have mercy". */
  gist: string | null;
  /** Words in the numbered verses that share the root. */
  rootWords: number;
}

/** A verse's words in reading order. Verse 0 is the unnumbered Basmalah heading the sura. */
export interface VerseWords {
  verse: number;
  words: Word[];
}

/** A form of a root: the word with its vowel marks folded away, and how it is usually written. */
export interface RootForm {
  /** The folded form, the value a filter passes back. */
  form: string;
  /** Its most common vocalized spelling. */
  spelling: string;
  gloss: string;
  words: number;
  verses: number;
}

export interface Root {
  root: string;
  /** The lexicon's senses, in its order, each once. */
  senses: string[];
  /** The most used first. */
  forms: RootForm[];
  /** Words in the numbered verses. */
  words: number;
}

/** A numbered verse that uses a root, with the root's words in it. */
export interface RootVerse {
  key: string;
  chapter: number;
  verse: number;
  words: Array<{ position: number; arabic: string; gloss: string }>;
  /** Every word of the verse in reading order, as a sura's words give them, so a verse is drawn word by word without another read. */
  all: Array<Pick<Word, "arabic" | "transliterated" | "gloss" | "root" | "gist">>;
  /** The verse in the translation asked for, as stored: the client strips the footnote mark. */
  text: string;
}

export interface RootVerses {
  items: RootVerse[];
  /** Verses that match in all. */
  total: number;
}

/** A gloss without the punctuation its sentence gave it. The parentheses stay: they mark words the Arabic implies. */
export const cleanGloss = (s: string) => s.trim().replace(/[\s,.;:!?-]+$/u, "");

/** The lexicon's text as a list of senses, each once, in order. */
export const senses = (meanings: string | null | undefined): string[] => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of (meanings ?? "").split(";")) {
    const s = part.trim().replace(/\s+/g, " ");
    if (!s || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    out.push(s);
  }
  return out;
};

/** quran_chapter_words rows, one per verse with parallel arrays, as verses of words. */
export function toVerseWords(rows: readonly ChapterWordsRow[]): VerseWords[] {
  return rows.map((r) => ({
    verse: r.verse_number,
    words: r.arabic.map((arabic, i) => ({
      position: i + 1,
      arabic,
      transliterated: r.transliterated[i] ?? "",
      gloss: cleanGloss(r.glosses[i] ?? ""),
      root: r.roots[i] || null,
      gist: r.root_gists[i] || null,
      rootWords: Number(r.root_words[i] ?? 0),
    })),
  }));
}

/** quran_root rows as the head of a root study; null when the root is used nowhere. */
export function toRoot(root: string, rows: readonly RootRow[]): Root | null {
  if (!rows.length) return null;
  const forms = rows.map((r) => ({
    form: r.form,
    spelling: r.spelling,
    gloss: cleanGloss(r.gloss),
    words: Number(r.words),
    verses: Number(r.verses),
  }));
  return {
    root,
    senses: senses(rows.find((r) => r.meanings)?.meanings),
    forms,
    words: forms.reduce((n, f) => n + f.words, 0),
  };
}

/** quran_root_verses rows as verses; every row carries the total. */
export function toRootVerses(rows: readonly RootVerseRow[]): RootVerses {
  return {
    items: rows.map((r) => ({
      key: formatKey(r.chapter_number, r.verse_number),
      chapter: r.chapter_number,
      verse: r.verse_number,
      words: r.word_indexes.map((position, i) => ({
        position,
        arabic: r.arabic[i] ?? "",
        gloss: cleanGloss(r.glosses[i] ?? ""),
      })),
      // A database a migration behind sends no verse words; the verse is then drawn without them.
      all: (r.verse_arabic ?? []).map((arabic, i) => ({
        arabic,
        transliterated: r.verse_transliterated?.[i] ?? "",
        gloss: cleanGloss(r.verse_glosses?.[i] ?? ""),
        root: r.verse_roots?.[i] || null,
        gist: r.verse_gists?.[i] || null,
      })),
      text: r.body,
    })),
    total: Number(rows[0]?.total ?? 0),
  };
}

/*
 * A root's letters as one Latin letter each, after Buckwalter's transliteration with its symbols
 * swapped for letters so an address needs no escaping: ر ح م is "rHm". Case matters. A root with
 * a letter outside the table (two in the data carry a replacement character) keeps its Arabic.
 */
const SLUG: Record<string, string> = {
  ا: "A",
  آ: "M",
  ب: "b",
  ت: "t",
  ث: "v",
  ج: "j",
  ح: "H",
  خ: "x",
  د: "d",
  ذ: "V",
  ر: "r",
  ز: "z",
  س: "s",
  ش: "c",
  ص: "S",
  ض: "D",
  ط: "T",
  ظ: "Z",
  ع: "E",
  غ: "g",
  ف: "f",
  ق: "q",
  ك: "k",
  ل: "l",
  م: "m",
  ن: "n",
  ه: "h",
  و: "w",
  ي: "y",
  ی: "Y",
};
const LETTER = Object.fromEntries(Object.entries(SLUG).map(([a, l]) => [l, a]));

/** A root as it goes in an address: "ر ح م" is "rHm". */
export function rootSlug(root: string): string {
  const letters = root.split(" ").filter(Boolean);
  return letters.every((c) => c in SLUG) ? letters.map((c) => SLUG[c]).join("") : root;
}

/** The root an address names, spelled as the data spells it; null for anything else. */
export function rootFromSlug(slug: string): string | null {
  const s = slug.trim();
  if (!s || s.length > 24) return null;
  if (/^[A-Za-z]+$/.test(s)) {
    const letters = [...s].map((l) => LETTER[l]);
    return letters.every(Boolean) ? letters.join(" ") : null;
  }
  // A root kept in Arabic, letters apart.
  return /^[\u0600-\u06FF\uFFFD]{1,2}(?: [\u0600-\u06FF\uFFFD]{1,2})*$/u.test(s) ? s : null;
}
