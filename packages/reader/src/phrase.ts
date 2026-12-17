import { foldForSearch } from "./search-fold.ts";

/** A word of any script: its letters, the marks set on them, and figures. */
const WORD = /[\p{L}\p{M}\p{N}]+/gu;

const wordsOf = (text: string) =>
  [...text.matchAll(WORD)].map((m) => ({
    word: foldForSearch(m[0].normalize("NFC")),
    start: m.index,
    end: m.index + m[0].length,
  }));

/**
 * Where a phrase first stands in a verse, word for word: the span from its first word to its last,
 * or null where the verse does not have those words in a row. Only the words are compared, folded
 * as search folds them, so the quotes, dashes, spacing and footnote marks between them may differ
 * from what was copied. Null too where the phrase is more than three quarters of the verse: a mark
 * picks a part out of the rest, and there it would have nothing to stand out from. The apps find it the same (`phrase.json` holds the cases all three share).
 */
export function phraseSpan(text: string, phrase: string): [number, number] | null {
  const sought = wordsOf(phrase);
  const words = wordsOf(text);
  if (!sought.length || sought.length * 4 > words.length * 3) return null;
  for (let at = 0; at + sought.length <= words.length; at++) {
    if (!sought.every((s, i) => words[at + i]?.word === s.word)) continue;
    const first = words[at];
    const last = words[at + sought.length - 1];
    return first && last ? [first.start, last.end] : null;
  }
  return null;
}
