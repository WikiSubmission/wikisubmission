// Whether a text Claude wrote quotes the Quran in the verse's own words, and draws what it shows.
// The pages written ahead (write/accounts.ts) and every overview (overviews.ts) are held to it.

import { MAX_VERSE_CARDS } from "../_shared/contract/index.ts";
import { AiError } from "./errors.ts";
import { publicDb } from "./library/db.ts";

const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();

/** The keys a citation names, a range verse by verse: "83:1-3, 7:85". */
export function keysIn(cited: string): string[] {
  const keys: string[] = [];
  for (const [, sura, first, last] of cited.matchAll(/(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?/gu))
    for (let v = Number(first); v <= Number(last ?? first); v++) keys.push(`${sura}:${v}`);
  return keys;
}

/**
 * The quotations of an account that are not their verse's words. A page promises that what it
 * sets in quotation marks before a verse's key is that verse as the translation has it, so a
 * reader can check it; a draft that changes a word or leaves a sentence out unmarked breaks that
 * and is written again. Only a quotation its citation follows at once is read, and one a
 * footnote follows is left alone, since those words may be the work's. A stretch of under five
 * words proves too little either way. The words a card marks, on the line that shows its verse
 * (`(2:255) "the words"`), are held to the same: words the verse does not have mark nothing.
 */
export function misquoted(text: string, verseOf: (key: string) => string | undefined): string[] {
  const wrong: string[] = [];
  for (const paragraph of text.replace(/[“”]/gu, '"').split("\n")) {
    // An unpaired mark would pair every later one with the wrong partner.
    if ((paragraph.match(/"/gu)?.length ?? 0) % 2) continue;
    const card = /^\s*\(([\d:,;\s-]+)\)\.?\s*"(.+)"\.?\s*$/u.exec(paragraph);
    if (card) {
      const verses = keysIn(card[1] ?? "").map(verseOf);
      const marked = wordsOf(card[2] ?? "");
      if (verses.length && verses.every((v) => v !== undefined) && marked)
        if (!wordsOf(verses.join(" ")).includes(marked)) wrong.push((card[2] ?? "").trim());
      continue;
    }
    for (const quoted of paragraph.matchAll(/"([^"]*)"/gu)) {
      const after = paragraph.slice((quoted.index ?? 0) + quoted[0].length);
      const cited = /^[.,;]?\s*\(([\d:,\s-]+)\)(?!\s*[\u00b9\u00b2\u00b3\u2070-\u2079])/u.exec(
        after,
      );
      if (!cited) continue;
      const verses = keysIn(cited[1] ?? "").map(verseOf);
      if (!verses.length || verses.some((v) => v === undefined)) continue;
      const whole = wordsOf(verses.join(" "));
      for (const stretch of (quoted[1] ?? "").split(/\.\.\.|…|\[[^\]]*\]/u)) {
        const words = wordsOf(stretch);
        if (words.split(" ").length >= 5 && !whole.includes(words)) wrong.push(stretch.trim());
      }
    }
  }
  return wrong;
}

/** A line that is a citation and nothing else, or one with the words its card marks after it. */
const CARD_LINE = /^\(([\d:,;\s-]+)\)\.?(?:\s*"(.+)"\.?)?$/u;

/**
 * An account's paragraphs as the screens build them, each as its lines: a blank line, a heading
 * or a list item ends one.
 */
function paragraphsOf(text: string): string[][] {
  const paragraphs: string[][] = [];
  let lines: string[] = [];
  const close = () => {
    if (lines.length) paragraphs.push(lines);
    lines = [];
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) close();
    else if (/^(?:#{1,6}|[-*•]|\d+[.)])\s/u.test(line)) {
      close();
      paragraphs.push([line]);
    } else lines.push(line);
  }
  close();
  return paragraphs;
}

/**
 * The lines of an account a reader would see broken, each with what is wrong. A quotation mark
 * left without its partner, which also hides the paragraph from `misquoted`. And a verse meant
 * as a card that no screen draws as one: a citation on a line of its own that shares its
 * paragraph, names a verse the translation lacks, runs backwards or asks for more than
 * `MAX_VERSE_CARDS`, each of which stays a key in parentheses on the page. A draft with either
 * is written again, as one that misquotes is.
 */
export function brokenLines(text: string, hasVerse: (key: string) => boolean): string[] {
  const broken: string[] = [];
  const shown = (line: string) => (line.length > 80 ? `${line.slice(0, 80)}...` : line);
  for (const lines of paragraphsOf(text.replace(/[“”]/gu, '"'))) {
    const paragraph = lines.join(" ");
    if ((paragraph.match(/"/gu)?.length ?? 0) % 2)
      broken.push(`a quotation mark without its partner: ${shown(paragraph)}`);
    for (const line of lines) {
      const cited = CARD_LINE.exec(line)?.[1];
      if (cited === undefined) continue;
      if (lines.length > 1) {
        broken.push(`a card that shares its paragraph: ${shown(line)}`);
        continue;
      }
      const keys = new Set<string>();
      let drawn = true;
      for (const [, sura, first, last = first] of cited.matchAll(
        /(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?/gu,
      )) {
        if (Number(last) < Number(first) || Number(last) - Number(first) >= MAX_VERSE_CARDS)
          drawn = false;
        else for (let v = Number(first); v <= Number(last); v++) keys.add(`${sura}:${v}`);
      }
      if (!drawn || !keys.size || keys.size > MAX_VERSE_CARDS || ![...keys].every(hasVerse))
        broken.push(`a card no screen draws: ${shown(line)}`);
    }
  }
  return broken;
}

/**
 * The quotations of a text that are not their verse's words, with the English of every verse the
 * text names. Nothing is read for a text that quotes nothing. A read that fails is an error, not
 * a pass: what could not be checked is not shown.
 */
export async function misquotedIn(
  text: string,
  signal: AbortSignal,
): Promise<{ wrong: string[]; verses: Map<string, string> }> {
  const verses = new Map<string, string>();
  const keys = /["\u201c]/u.test(text) ? [...new Set(keysIn(text))] : [];
  if (!keys.length) return { wrong: [], verses };
  const { data, error } = await publicDb()
    .from("quran_verses")
    .select("verse_id,english")
    .in("verse_id", keys)
    .abortSignal(signal);
  if (error) throw new AiError("upstream", `verses: ${error.message}`);
  for (const v of data ?? []) verses.set(v.verse_id, v.english.replaceAll("\u00b1", ""));
  return { wrong: misquoted(text, (key) => verses.get(key)), verses };
}
