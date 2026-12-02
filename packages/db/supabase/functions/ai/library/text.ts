// Cutting text into passages. A passage is a window of about WINDOW_WORDS words, long enough to
// carry an idea and short enough that search can point at it. Windows over a stream (a recording,
// a newsletter) overlap a little, so a sentence cut at one edge is whole in the next window.

export const WINDOW_WORDS = 180;
const OVERLAP_WORDS = 30;
/** A paragraph longer than this is cut on its own rather than kept whole. */
const LONG_PARAGRAPH = WINDOW_WORDS * 2;

export const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** Collapses runs of spaces and joins a word hyphenated across a line break. */
export const clean = (text: string) =>
  text
    .replace(/(\w)-\s*\n\s*(\w)/g, "$1$2")
    .replace(/\s+/g, " ")
    .trim();

/** A span of a stream with where it starts: a caption, a paragraph. */
export interface Piece {
  text: string;
  /** Where the piece is, carried to the window it opens: a timestamp in seconds, a page. */
  at?: number | undefined;
}

export interface Window {
  text: string;
  /** The `at` of the window's first piece. */
  at?: number | undefined;
  /** Where each piece starts in `text`, in characters, with its `at`: what a place inside lies in. Set by `windows`. */
  parts?: Array<{ at: number | undefined; offset: number }>;
}

/**
 * Groups pieces into windows of about WINDOW_WORDS words, each starting where the last left off
 * less about OVERLAP_WORDS words. A single piece longer than LONG_PARAGRAPH is cut by words.
 */
export function windows(pieces: Piece[]): Window[] {
  const split: Piece[] = [];
  for (const p of pieces) {
    const text = clean(p.text ?? "");
    if (!text) continue;
    const w = text.split(" ");
    if (w.length <= LONG_PARAGRAPH) split.push({ text, at: p.at });
    else
      for (let i = 0; i < w.length; i += WINDOW_WORDS)
        split.push({ text: w.slice(i, i + WINDOW_WORDS).join(" "), at: p.at });
  }
  const out: Window[] = [];
  let start = 0;
  while (start < split.length) {
    let end = start;
    let count = 0;
    while (end < split.length && (count < WINDOW_WORDS || end === start)) {
      count += words(split[end]?.text ?? "");
      end++;
    }
    const taken = split.slice(start, end);
    const parts: Window["parts"] = [];
    let offset = 0;
    for (const p of taken) {
      parts.push({ at: p.at, offset });
      offset += p.text.length + 1;
    }
    out.push({ text: taken.map((p) => p.text).join(" "), at: split[start]?.at, parts });
    if (end >= split.length) break;
    // Step back over the last pieces until about OVERLAP_WORDS words are repeated.
    let back = end;
    let repeated = 0;
    while (back - 1 > start && repeated < OVERLAP_WORDS) {
      back--;
      repeated += words(split[back]?.text ?? "");
    }
    start = back > start ? back : end;
  }
  return out;
}

/** Paragraphs of plain text or Markdown: blank lines separate them. */
export const paragraphs = (text: string): Piece[] =>
  text
    .split(/\n\s*\n/)
    .map((p) => ({ text: p }))
    .filter((p) => p.text.trim());

/** "12:34" or "1:02:03" as seconds; null for anything else. */
export function seconds(stamp: string): number | null {
  const parts = stamp.trim().split(":");
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+([.,]\d+)?$/.test(p)))
    return null;
  return Math.floor(parts.reduce((total, p) => total * 60 + Number(p.replace(",", ".")), 0));
}

/** Seconds as a readout: 754 is "12:34", 3723 is "1:02:03". */
export function stamp(total: number): string {
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** The cues of an SRT or WebVTT file, each with its start in seconds. */
export function captions(text: string): Piece[] {
  const out: Piece[] = [];
  for (const block of text.replace(/\r/g, "").split(/\n\s*\n/)) {
    const lines = block.split("\n").map((l) => l.trim());
    const timing = lines.findIndex((l) => l.includes("-->"));
    if (timing < 0) continue;
    const start = seconds((lines[timing] ?? "").split("-->")[0]?.trim().split(" ")[0] ?? "");
    const body = lines
      .slice(timing + 1)
      .join(" ")
      .replace(/<[^>]+>/g, "")
      .trim();
    if (body) out.push({ text: body, at: start ?? undefined });
  }
  return out;
}

/** What a transcriber writes for sound that is not speech: "[Music]", "[ Silence ]". */
const NOT_SPEECH = /\[[^\]]*\]/g;
/** A phrase of up to eight words said three or more times in a row, as a stuck transcriber writes it. */
const STUCK = /\b((?:[\w']+[\s,.]+){0,7}?[\w']+)(?:[\s,.]+\1\b){2,}/gi;
/** A passage with fewer words of speech than this is noise between two real ones. */
export const MIN_SPEECH_WORDS = 25;

/** A transcript segment's speech: non-speech tags taken out and a phrase stuck on repeat said once. */
export const speechOf = (text: string) => clean(text.replace(NOT_SPEECH, " ")).replace(STUCK, "$1");

/** A window of a transcript, with the share of the stretch it covers that was speech. */
export interface SpeechWindow extends Window {
  quality: number;
}

/**
 * A transcript's segments as windows of speech. Non-speech tags, a segment repeating the one
 * before it, and loops inside a segment are taken out, so the windows hold only what was said,
 * each starting at its own segment's time. A window's quality is the share of the segments it
 * spans that survived, by words, so a stretch that was mostly music scores low; a window with too
 * little speech to carry an idea is dropped.
 */
export function speechWindows(segments: Piece[]): SpeechWindow[] {
  const share: number[] = [];
  const kept: Piece[] = [];
  let before = "";
  segments.forEach((s, i) => {
    const raw = words(clean(s.text ?? ""));
    const speech = speechOf(s.text ?? "");
    const fresh = speech && speech.toLowerCase() !== before;
    if (speech) before = speech.toLowerCase();
    share.push(raw && fresh ? Math.min(1, words(speech) / raw) : 0);
    if (fresh) kept.push({ text: speech, at: i });
  });
  const cut = windows(kept);
  return cut.flatMap((w, j) => {
    if (words(w.text) < MIN_SPEECH_WORDS) return [];
    const from = w.at ?? 0;
    const to = Math.max(from + 1, cut[j + 1]?.at ?? segments.length);
    const spanned = share.slice(from, to);
    const quality = spanned.reduce((a, b) => a + b, 0) / spanned.length;
    return [{ text: w.text, at: segments[from]?.at, quality: Math.round(quality * 100) / 100 }];
  });
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  hellip: "...",
  mdash: ", ",
  ndash: "-",
  rsquo: "'",
  lsquo: "'",
  rdquo: '"',
  ldquo: '"',
};

/**
 * A code point a database text column holds: not NUL, not half of a surrogate pair, and within
 * Unicode, where String.fromCodePoint would throw.
 */
const storable = (code: number) =>
  Number.isInteger(code) && code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff);

/** Named and numeric character references as the characters they stand for. */
export const decodeEntities = (html: string) =>
  html.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, ref: string) => {
    if (ref[0] === "#") {
      const code =
        ref[1]?.toLowerCase() === "x" ? parseInt(ref.slice(2), 16) : Number(ref.slice(1));
      return storable(code) ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[ref.toLowerCase()] ?? whole;
  });

/** What a piece of an article was on its page: prose, a heading, a quotation, or a list's item. */
export type Shape = "paragraph" | "heading" | "quote" | "item";

export interface Shaped extends Piece {
  shape: Shape;
  /** A heading's level, 1 to 6. */
  level?: number | undefined;
  /** An item of a numbered list. */
  ordered?: boolean | undefined;
}

const MARK = "\u0001";
/**
 * The marks that sit inside a line (a link, emphasis, a span), taken out with nothing in their
 * place, so "the <em>contempt</em>." reads "the contempt." rather than "the contempt .". Every
 * other tag is a break between words.
 */
const INLINE =
  /<\/?(?:a|abbr|b|cite|code|em|i|mark|q|s|small|span|strong|sub|sup|time|u)(?:\s[^>]*)?>/gi;
/** A mark and its tag, as `htmlBlocks` reads them back out of a piece. */
const MARKED = new RegExp(`${MARK}(\\/?[a-z]+\\d?)${MARK}`, "g");

/**
 * An article's HTML as its pieces with their shapes, split exactly as `htmlParagraphs` splits
 * it, so a piece's position is the same either way (citations and evidence point at positions).
 * A heading, a quotation's paragraphs and a list's items say what they were; everything else
 * is a paragraph. The words are the same as `htmlParagraphs` gives, trimmed.
 */
export function htmlBlocks(html: string): Shaped[] {
  const marked = html
    .replace(/<(script|style|figure|iframe)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<h([1-6])(?:\s[^>]*)?>/gi, (_, n: string) => `${MARK}h${n}${MARK}`)
    .replace(/<blockquote(?:\s[^>]*)?>/gi, `${MARK}q${MARK}`)
    .replace(/<\/blockquote>/gi, `${MARK}/q${MARK}\n\n`)
    .replace(/<(ol|ul)(?:\s[^>]*)?>/gi, (_, tag: string) => `${MARK}${tag.toLowerCase()}${MARK}`)
    .replace(/<\/(ol|ul)>/gi, `${MARK}/l${MARK}\n\n`)
    .replace(/<li(?:\s[^>]*)?>/gi, `${MARK}li${MARK}`)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|h[1-6]|li|blockquote|div|tr|pre)>/gi, "\n\n")
    .replace(INLINE, "")
    .replace(/<[^>]+>/g, " ");
  let quoted = 0;
  const lists: boolean[] = [];
  const shaped: Shaped[] = [];
  for (const piece of paragraphs(decodeEntities(marked).replace(/[ \t]+/g, " "))) {
    let heading: number | undefined;
    let item = false;
    // The marks are read in order, so a list or a quotation closed by a piece with no words of
    // its own still closes, while that piece is left out as `htmlParagraphs` leaves it out.
    const text = piece.text
      .replace(MARKED, (_, tag: string) => {
        if (tag[0] === "h" && tag.length === 2) heading = Number(tag[1]);
        else if (tag === "q") quoted += 1;
        else if (tag === "/q") quoted = Math.max(0, quoted - 1);
        else if (tag === "ol" || tag === "ul") lists.push(tag === "ol");
        else if (tag === "/l") lists.pop();
        else if (tag === "li") item = true;
        return "";
      })
      .trim();
    if (!text) continue;
    if (heading) shaped.push({ text, shape: "heading", level: heading });
    else if (item) shaped.push({ text, shape: "item", ordered: lists.at(-1) ?? false });
    else if (quoted > 0) shaped.push({ text, shape: "quote" });
    else shaped.push({ text, shape: "paragraph" });
  }
  return shaped;
}

/**
 * An article's HTML as paragraphs: a block element (a paragraph, a heading, a list item, a quote)
 * ends one, scripts and styles are dropped, and the rest of the markup is taken out.
 */
export function htmlParagraphs(html: string): Piece[] {
  const text = html
    .replace(/<(script|style|figure|iframe)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|h[1-6]|li|blockquote|div|tr|pre)>/gi, "\n\n")
    .replace(INLINE, "")
    .replace(/<[^>]+>/g, " ");
  return paragraphs(decodeEntities(text).replace(/[ \t]+/g, " "));
}
