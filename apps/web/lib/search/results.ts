import { MATCH_CLOSE, MATCH_OPEN } from "@ws/db/contract";
import { contextSpan } from "@ws/quran";

/**
 * A verse and its notes have different authors, even when the search index stores them together.
 * A window that starts inside a note opens with "Footnote:" itself, the verse wholly left out.
 */
export function versePreview(text: string): { text: string; note: boolean; extra: string[] } {
  const parts = text.split(/(?:^|\s+)Footnotes?:\s*/i);
  // A window cut just after the word, before its colon, leaves only "Footnote ...": the verse ends there.
  const verse = (parts[0] ?? "").replace(/\s+Footnotes?\s*(\.\.\.)?\s*$/i, " ...").trim();
  const notes = parts
    .slice(1)
    .map((part) => part.trim())
    .filter(Boolean);
  const matchedNote = notes.findIndex((note) => note.includes(MATCH_OPEN));
  if (matchedNote >= 0 && !verse.includes(MATCH_OPEN)) {
    return {
      text: notes[matchedNote] ?? "",
      note: true,
      extra: [verse, ...notes.filter((_, index) => index !== matchedNote)].filter(Boolean),
    };
  }
  return { text: verse, note: false, extra: notes };
}

/**
 * A short window of a library passage around its first match, as the Quran's own search shows a
 * long footnote: whole sentences where they fit (contextSpan), about three lines in all at a
 * sheet's width, with an ellipsis where words were left out. The passage's own leading and
 * trailing ellipses count as words left out, and its first or last words as no sentence's edge.
 * A match the window cuts through stays marked, closed where the window ends.
 */
export function matchWindow(text: string, before = 6, length = 32): string {
  const cutBefore = /^\.\.\.\s/.test(text);
  const cutAfter = /\s\.\.\.$/.test(text);
  const all = text
    .replace(/^\.\.\.\s+/, "")
    .replace(/\s+\.\.\.$/, "")
    .split(/\s+/)
    .filter(Boolean);
  const hit = Math.max(
    0,
    all.findIndex((w) => w.includes(MATCH_OPEN)),
  );
  const { start, end } = contextSpan(all, hit, before, length, {
    start: !cutBefore,
    end: !cutAfter,
  });
  // Whether a mark is open where the window starts, and still open where it ends.
  const openAt = (upTo: number) =>
    all.slice(0, upTo).reduce((open, w) => {
      const o = w.lastIndexOf(MATCH_OPEN);
      const c = w.lastIndexOf(MATCH_CLOSE);
      return o > c ? true : c > o ? false : open;
    }, false);
  const words = all.slice(start, end);
  if (openAt(start)) words[0] = `${MATCH_OPEN}${words[0]}`;
  if (openAt(end)) words[words.length - 1] = `${words.at(-1)}${MATCH_CLOSE}`;
  const head = start > 0 || cutBefore ? "... " : "";
  const tail = end < all.length || cutAfter ? " ..." : "";
  return `${head}${words.join(" ")}${tail}`;
}
