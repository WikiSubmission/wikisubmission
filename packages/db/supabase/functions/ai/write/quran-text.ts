// The Quran's text as the Daily reading's writer reads and checks it: a verse made plain, a name
// found in it, a quotation held to it word for word, and the dash the house voice never writes.

/** A verse as the translation has it, footnote marks and all. */
export interface VerseRow {
  key: string;
  sura: number;
  verse: number;
  text: string;
}

/**
 * A dash in prose, which the voice never writes: an en or em dash (built from their code points so
 * none is in the file), a hyphen standing apart or doubled, or a range written with one ("7:11-12").
 * A hyphen inside a name ("Zul-Qarnain") is not one.
 */
export const DASH = new RegExp(
  `[${String.fromCharCode(0x2013, 0x2014)}]|(^|\\s)-|-(\\s|$)|--|\\d\\s*-\\s*\\d`,
);

/** A verse as a reader sees it: its footnote markers gone, its spaces single. */
export const plainVerse = (s: string) => s.replace(/±/g, "").replace(/\s+/g, " ").trim();

/** A name or text folded for comparing: no accents, no apostrophes, lower case. */
export const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/['‘’ʿ`]/g, "")
    .toLowerCase();

const literal = (s: string) => s.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&");

/** Whether `text` holds `name` as a whole word or phrase, accents and case aside. */
export function names(text: string, name: string): boolean {
  const n = fold(name).trim();
  if (!n) return false;
  return new RegExp(`(?<![a-z])${literal(n)}(?![a-z])`).test(fold(text));
}

/** Text compared with a verse: plain, its double quotation marks gone, its apostrophes straight. */
const spoken = (s: string) =>
  plainVerse(s)
    .replace(/[‘’]/g, "'")
    .replace(/["“”„]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** The spans a text sets in double quotation marks, straight or curly. */
export const quotationsIn = (text: string): string[] =>
  [...text.matchAll(/["“]([^"“”]+)["”]/g)].map((m) => (m[1] ?? "").trim()).filter(Boolean);

/** A text with its quotations taken out, for the checks that hold to the writer's own words. */
export const outsideQuotations = (text: string) => text.replace(/["“][^"“”]*["”]/g, " ");

/**
 * Whether `quote` stands word for word in `verse`, as whole words: footnote markers, quotation
 * marks, the punctuation a sentence puts at its ends and the case of its first letter aside.
 */
export function standsIn(verse: string, quote: string): boolean {
  const q = spoken(quote).replace(/^[\s,.;:?!]+|[\s,.;:?!]+$/g, "");
  if (!q) return false;
  const v = spoken(verse);
  const first = q.charAt(0);
  return [
    q,
    `${first === first.toLowerCase() ? first.toUpperCase() : first.toLowerCase()}${q.slice(1)}`,
  ].some((form) => new RegExp(`(?<![A-Za-z'])${literal(form)}(?![A-Za-z'])`).test(v));
}
