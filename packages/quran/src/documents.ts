/**
 * The introduction and the appendices as structured text: what a block holds, as stored in
 * quran_document_blocks. The shapes are a compatibility surface; a new kind of run or block is
 * added, never renamed.
 */

/**
 * A stretch of text and its emphasis (`ar` is Arabic quoted in the line), or a break, a citation
 * or value set right from here, or a picture in the line.
 */
export type Run =
  | { t: string; b?: true; i?: true; u?: true; sup?: true; ar?: true }
  | { br: true }
  | { tab: true }
  | { img: { id: string; w: number; h: number } };

/** A numbered item: its marker ("1.", "(3)", "[12]"), its text, and a value set right, if any. */
export interface ListItem {
  marker: string;
  runs: Run[];
  value?: Run[];
}

/**
 * One vocabulary for every document, shaped for the screen rather than copied from the printed
 * page. Headings are leading, in two levels; prose is leading; a display line is a short
 * formula or a long constructed number, set apart; a quote is scripture with its citations; a
 * note is other boxed text.
 */
export type Block =
  | { kind: "heading"; level: 1 | 2; runs: Run[] }
  /** A caption names the table beside it; a signature closes a piece, line by line. */
  | { kind: "paragraph"; runs: Run[]; caption?: true; signature?: true }
  | { kind: "display"; runs: Run[]; numeric?: true }
  | { kind: "list"; items: ListItem[] }
  | { kind: "quote"; blocks: Block[] }
  | { kind: "note"; blocks: Block[] }
  /** `header` is how many leading rows name the columns; `notes` sit beneath it. */
  | { kind: "table"; rows: Run[][][]; header?: number; caption?: Run[]; notes?: Run[][] }
  /** `alt` says what the picture shows, in a sentence; `pnpm db check content` holds every figure to one. */
  | { kind: "figure"; figure: string; width: number; alt: string }
  | { kind: "divider" };

export interface BookDocument {
  /** "introduction" or "appendix-N". */
  key: string;
  appendix: number | null;
  title: string;
  firstPage: string;
  lastPage: string;
  /** The printed original, still offered beside the text. */
  pdf: string;
  /** In reading order, each with the book page it starts on and its place in the document. */
  blocks: Array<Block & { page: string; position: number }>;
}

/** A run's text, or nothing for a break, a tab, or a picture. */
export const runText = (r: Run) => ("t" in r ? r.t : "");

/** The plain text of blocks, for search and for a picture's description. */
export function blocksText(blocks: Block[]): string {
  const runs = (r: Run[] = []) => r.map(runText).join("");
  return blocks
    .map((b) => {
      switch (b.kind) {
        case "list":
          return b.items.map((it) => `${it.marker} ${runs(it.runs)} ${runs(it.value)}`).join("\n");
        case "table":
          return [
            runs(b.caption),
            ...b.rows.map((row) => row.map((c) => runs(c)).join(" ")),
            ...(b.notes ?? []).map((n) => runs(n)),
          ].join("\n");
        case "quote":
        case "note":
          return blocksText(b.blocks);
        case "figure":
          return b.alt;
        case "divider":
          return "";
        default:
          return runs(b.runs);
      }
    })
    .join("\n");
}

/** Curly quotes and apostrophes as straight ones, lowercased: how search compares words. */
const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"');

/** A word that ends a sentence, past any closing quote, bracket, mark or footnote star. */
const SENTENCE_END = /[.!?]["'\u201d\u2019)\]\u27e7*]*$/;
/** Abbreviations and initials, whose period ends no sentence. */
const ABBREVIATION = /^(?:[A-Z]|e\.g|i\.e|cf|vs|dr|mr|mrs|ms|st|vol|ch|app|pp?)\.$/i;
/** A list's number ("3."), which ends no sentence where one has just ended. */
const LIST_NUMBER = /^\(?\d{1,3}[.)]$/;
const endsSentence = (word: string) =>
  SENTENCE_END.test(word) && !ABBREVIATION.test(word) && !/\.\.\.$|\u2026$/.test(word);

/**
 * Which of a passage's words to show around the one that matched: its sentence from the start,
 * and as many whole sentences after it (or before, near the passage's end) as fit in `length`
 * words. A sentence a little longer than that is finished rather than cut. A match far into a
 * long sentence opens on as many of that sentence's words before it as fit, at least `before`.
 * `edges` says whether the passage's own first and last words are a sentence's, false where the
 * text was itself cut from something longer.
 */
export function contextSpan(
  words: readonly string[],
  hit: number,
  before: number,
  length: number,
  edges: { start: boolean; end: boolean } = { start: true, end: true },
): { start: number; end: number } {
  const n = words.length;
  if (n <= length) return { start: 0, end: n };
  const ends: number[] = [];
  words.forEach((w, i) => {
    const listed = LIST_NUMBER.test(w) && (i === 0 || ends.at(-1) === i);
    if ((endsSentence(w) && !listed) || (i === n - 1 && edges.end)) ends.push(i + 1);
  });
  const starts = [...(edges.start ? [0] : []), ...ends.filter((e) => e < n)];
  const at = Math.max(0, Math.min(hit, n - 1));
  const own = starts.filter((s) => s <= at).at(-1);
  const snapped = own !== undefined && at - own <= length / 2;
  let start = snapped ? own : Math.max(0, Math.min(at - before, n - length));
  const after = ends.filter((e) => e > at);
  const end =
    after.filter((e) => e <= start + length).at(-1) ??
    after.find((e) => e <= start + length + Math.ceil(length / 4)) ??
    Math.min(n, start + length);
  if (snapped) {
    // Room left near the passage's end goes to the sentences before the match.
    for (const s of starts.filter((s) => s < start).reverse()) {
      if (end - s > length) break;
      start = s;
    }
  } else {
    // Room left after a sentence that ends soon goes to its words before the match.
    start = Math.min(start, Math.max(own ?? 0, end - length));
  }
  return { start, end };
}

/**
 * The words around the first match in a long passage, in whole sentences where they fit
 * (contextSpan), with an ellipsis where the passage goes on. A passage short enough to read whole
 * is left whole.
 */
export function excerpt(text: string, words: string[], before = 12, length = 44): string {
  const all = text.split(/\s+/).filter(Boolean);
  if (all.length <= length) return all.join(" ");
  const wanted = words.map(fold).filter(Boolean);
  const hit = Math.max(
    0,
    all.findIndex((w) => wanted.some((q) => fold(w).includes(q))),
  );
  const { start, end } = contextSpan(all, hit, before, length);
  return `${start > 0 ? "\u2026 " : ""}${all.slice(start, end).join(" ")}${end < all.length ? " \u2026" : ""}`;
}
