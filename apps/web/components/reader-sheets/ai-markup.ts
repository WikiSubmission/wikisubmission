import { MAX_VERSE_CARDS } from "@ws/db/contract";
import { APPENDIX_COUNT, hasVerse } from "@ws/quran";

/*
 * An answer's text as structure, apart from how it is drawn, so the rules can be tested and the
 * iOS app can mirror them: blocks from its lines (paragraphs, headings, lists), and within a line
 * bold, italics, the verses it cites, the appendices it names, and the Library works the service
 * linked where a sentence names the one it cites.
 */

/** A run of a line: text, bold or italic runs, or a verse the answer cites. */
export type Span =
  | { kind: "text"; text: string }
  | { kind: "strong" | "em"; at: number; spans: Span[] }
  | { kind: "verse"; at: number; chapter: number; verse: number; label: string }
  | { kind: "appendix"; at: number; number: number; label: string }
  | { kind: "work"; at: number; href: string; label: string }
  /** An address written out in a work's text, "https://example.org/page": a link to it. */
  | { kind: "link"; at: number; href: string }
  /** A footnote: the number of the source the claim before it rests on (`AiSource.footnote`). */
  | { kind: "note"; at: number; number: number }
  /**
   * An issue named by its month, "the November 2017 issue": the way to the source of that date
   * the answer cites, where one is (`issueSource`), else its words.
   */
  | { kind: "issue"; at: number; date: string; label: string };

export type Block =
  | { kind: "heading"; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "list"; ordered: boolean; items: string[] };

/** The superscript digits a footnote is written in, zero to nine (`superscript` in the service). */
const SUPERSCRIPTS = "\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079";
const noteNumber = (digits: string) =>
  Number([...digits].map((d) => SUPERSCRIPTS.indexOf(d)).join(""));

/** The months, by which an answer names an issue of a newsletter it cites. */
const MONTHS =
  "(?:January|February|March|April|May|June|July|August|September|October|November|December)";

/** A verse key or a range, as the service reads one: 2:255, 2:255-257. */
const KEY = String.raw`\d{1,3}:\d{1,3}(?:-\d{1,3})?`;
const KEYS = new RegExp(KEY, "g");

/**
 * Bold; italics in either spelling, whose marker must hug its words, so "2 * 19 * 3" stays
 * arithmetic and a snake_case word stays one word; then a citation. A citation is what the
 * service lists as a source (`VERSES` in `functions/ai/wikisubmission.ts`): a parenthesis of
 * nothing but keys, "(2:255)", "(4:29, 17:33)". A key in square brackets, which the model
 * sometimes writes for one, counts too. Then a key in a sentence ("5:91 says", "the footnote to
 * 2:219"), linked but not listed, unless what surrounds it says it is something else
 * (`otherKey`). Then an appendix by its number, "Appendix 35". Then a work's name the service
 * linked, `[Submitters Perspective](/library/work/...)` (`linkNamed` in that same file); a link to
 * anywhere else stays as written. Then a footnote, the superscript number the service writes after
 * a claim for the source it rests on. Then an issue by its month, "November 2017 issue", which the
 * answer writes for a newsletter it cites (`issueSource`).
 */
const PATTERNS = [
  String.raw`\*\*(.+?)\*\*`,
  String.raw`(?<![*\w])\*(?![\s*])([^*\n]+?)(?<!\s)\*(?![*\w])`,
  String.raw`(?<!\w)_(?![\s_])([^_\n]+?)(?<!\s)_(?!\w)`,
  String.raw`\((${KEY}(?:\s*[,;]\s*${KEY})*)\)`,
  String.raw`\[(${KEY})\]`,
  String.raw`(?<![\w:./\u2013-])(${KEY})(?!\w|:\d|\.\d)`,
  String.raw`\b(Appendix\s+(\d{1,2}))\b`,
  String.raw`\[([^\]\n]+)\]\((/library/work/[^\s()]+)\)`,
  `([${SUPERSCRIPTS}]+)`,
  String.raw`\b((${MONTHS}\s+\d{4})\s+issue)\b`,
];
const INLINE = new RegExp(PATTERNS.join("|"), "g");
/**
 * The same, and an address written out: a work's text names its sources by their addresses, where
 * an answer never writes one. What follows an address in its sentence is not part of it
 * (`addressOf`).
 */
const INLINE_LINKED = new RegExp([...PATTERNS, String.raw`(https?://[^\s<>"]+)`].join("|"), "g");

/** An address as written, without the sentence's punctuation after it or a parenthesis closed around it. */
const addressOf = (written: string) => {
  let href = written.replace(/[.,;:!?'"\u2019\u201d\]]+$/, "");
  while (href.endsWith(")") && !href.includes("("))
    href = href.slice(0, -1).replace(/[.,;:!?]+$/, "");
  return href;
};

/** The books of the Bible and their usual short forms. */
const BOOKS =
  "Genesis|Gen|Exodus|Exod|Ex|Leviticus|Lev|Numbers|Num|Deuteronomy|Deut|Joshua|Judges|Ruth|Samuel|Sam|Kings|Chronicles|Chron|Ezra|Nehemiah|Esther|Job|Psalms?|Ps|Proverbs|Prov|Ecclesiastes|Eccl|Song of (?:Songs|Solomon)|Isaiah|Isa|Jeremiah|Jer|Lamentations|Ezekiel|Ezek|Daniel|Dan|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Zech|Malachi|Mal|Matthew|Matt|Mat|Mt|Mark|Mk|Luke|Lk|John|Jn|Acts|Romans|Rom|Corinthians|Cor|Galatians|Gal|Ephesians|Eph|Philippians|Phil|Colossians|Col|Thessalonians|Thess|Timothy|Tim|Titus|Philemon|Hebrews|Heb|James|Jas|Peter|Pet|Jude|Revelations?|Rev";
/** A reference to a verse or a range of the Bible's: 14:16, 1:1-4, 18:36 to 19:1, or a chapter alone. */
const REF = String.raw`\d{1,3}(?::\d{1,3})?(?:\s*[-\u2013]\s*\d{1,3}(?::\d{1,3})?)?`;
/**
 * What makes a key just after it the Bible's: a book's name ("John 14:16"), a Gospel's before a
 * parenthesis ("Gospel of John (1:1"), and the references that run on from either ("John 2:11,
 * 4:54", "(1:1-6:11; 6:35"). A prophet's name alone before a parenthesis stays the Quran's:
 * John, Job and Jonah are the Quran's too ("John (19:7)").
 */
const BIBLE = new RegExp(
  String.raw`(?:\b(?:${BOOKS})\.?\s*|\bGospel of (?:Matthew|Mark|Luke|John)\s*\(\s*)(?:${REF}\s*(?:[,;]|\band\b)\s*)*$`,
);
/** A key written as the Bible's, for weighing a passage: a book's name and its reference. */
const BIBLE_KEY = new RegExp(String.raw`\b(?:${BOOKS})\.?\s+\d{1,3}:\d{1,3}`, "g");
/** A key written as the Quran's: in Dr. Khalifa's brackets, or after the scripture's name. */
const QURAN_KEY = /\[\d{1,3}:\d{1,3}|\b(?:Quran|Qur'an|Koran|Sura|Surah)\s*\[?\(?\d{1,3}:\d{1,3}/gi;
/** The Quran named just before a key: "Quran 6:150", "Sura 3:7". */
const QURAN_BEFORE = /\b(?:Quran|Qur'an|Koran|Sura|Surah)\s*\(?$/i;

/**
 * Whose bare keys a passage's are, for text that is not an answer (a book of the Library): the
 * Bible's where it writes more of its keys as the Bible's than as the Quran's, as a study of the
 * Gospels does, so its "(28:1)" is Matthew's; else the Quran's, as an answer's citations are.
 * A Bible passage still links a key in brackets or after the Quran's name.
 */
export function scriptureOf(texts: readonly string[]): "quran" | "bible" {
  let bible = 0;
  let quran = 0;
  for (const t of texts) {
    bible += t.match(BIBLE_KEY)?.length ?? 0;
    quran += t.match(QURAN_KEY)?.length ?? 0;
  }
  return bible > quran ? "bible" : "quran";
}

/** Words before a key that make it a moment in a recording or a ratio: "at 12:34", "ratio 3:2". */
const MOMENT_BEFORE = /\b(?:at|around|minute|minutes|timestamp|ratio|ratios)\s*$/i;
/** Words after a key that make it a moment or a time of day: "the 4:55 mark", "5:30 pm". */
const MOMENT_AFTER =
  /^\s*(?:mark\b|a\.?m\b|p\.?m\b|o'clock|in the (?:sermon|recording|video|audio|talk|lecture|program))/i;

/**
 * Whether a key in a sentence is something other than a verse: a Bible reference ("John 14:16"),
 * a moment in a recording or of the day ("at 12:34 in the sermon", "5:30 pm"), or a ratio.
 */
const otherKey = (text: string, at: number, end: number) => {
  const before = text.slice(Math.max(0, at - 40), at);
  return BIBLE.test(before) || MOMENT_BEFORE.test(before) || MOMENT_AFTER.test(text.slice(end));
};

/** Appends a span, running text into the text before it. */
const add = (spans: Span[], span: Span) => {
  const last = spans.at(-1);
  if (span.kind !== "text") spans.push(span);
  else if (!span.text) return;
  else if (last?.kind === "text") last.text += span.text;
  else spans.push(span);
};

/** A cited key, when its verse exists: the service drops one that does not, and so does this. */
const cite = (label: string, at: number): Span | null => {
  const m = /^(\d+):(\d+)/.exec(label);
  const chapter = Number(m?.[1]);
  const verse = Number(m?.[2]);
  return hasVerse(chapter, verse) ? { kind: "verse", at, chapter, verse, label } : null;
};

/** A citation's spans, or null when it names no verse that exists and stays as written. */
function citation(m: RegExpMatchArray, at: number): Span[] | null {
  const group = m[4];
  if (group === undefined) {
    const one = cite(m[5] ?? "", at);
    return one ? [one] : null;
  }
  const spans: Span[] = [{ kind: "text", text: "(" }];
  let from = 0;
  let any = false;
  for (const k of group.matchAll(KEYS)) {
    add(spans, { kind: "text", text: group.slice(from, k.index) });
    const verse = cite(k[0], at + 1 + k.index);
    any ||= verse !== null;
    add(spans, verse ?? { kind: "text", text: k[0] });
    from = k.index + k[0].length;
  }
  add(spans, { kind: "text", text: `${group.slice(from)})` });
  return any ? spans : null;
}

/**
 * One line's runs: bold and italics kept, cited verses as verses. In a passage that is the
 * Bible's (`scriptureOf`), only a key in brackets or after the Quran's name is a verse.
 */
export function spansOf(
  text: string,
  scripture: "quran" | "bible" = "quran",
  /** Whether an address written out is a link: a work's text, never an answer. */
  linked = false,
): Span[] {
  const bible = scripture === "bible";
  const spans: Span[] = [];
  let last = 0;
  for (const m of text.matchAll(linked ? INLINE_LINKED : INLINE)) {
    const at = m.index;
    const inner = m[1] ?? m[2] ?? m[3];
    if (inner !== undefined) {
      add(spans, { kind: "text", text: text.slice(last, at) });
      add(spans, {
        kind: m[1] !== undefined ? "strong" : "em",
        at,
        spans: spansOf(inner, scripture, linked),
      });
      last = at + m[0].length;
      continue;
    }
    if (m[14] !== undefined) {
      const href = addressOf(m[14]);
      add(spans, { kind: "text", text: text.slice(last, at) });
      add(spans, { kind: "link", at, href });
      last = at + href.length;
      continue;
    }
    const bare = m[6];
    if (bare !== undefined) {
      const other =
        otherKey(text, at, at + bare.length) || (bible && !QURAN_BEFORE.test(text.slice(0, at)));
      const verse = other ? null : cite(bare, at);
      if (!verse) continue;
      add(spans, { kind: "text", text: text.slice(last, at) });
      add(spans, verse);
      last = at + bare.length;
      continue;
    }
    if (m[12] !== undefined) {
      add(spans, { kind: "text", text: text.slice(last, at) });
      add(spans, { kind: "issue", at, date: m[13] ?? "", label: m[12] });
      last = at + m[0].length;
      continue;
    }
    if (m[11] !== undefined) {
      add(spans, { kind: "text", text: text.slice(last, at) });
      add(spans, { kind: "note", at, number: noteNumber(m[11]) });
      last = at + m[0].length;
      continue;
    }
    if (m[9] !== undefined) {
      add(spans, { kind: "text", text: text.slice(last, at) });
      add(spans, { kind: "work", at, href: m[10] ?? "", label: m[9] });
      last = at + m[0].length;
      continue;
    }
    if (m[7] !== undefined) {
      const number = Number(m[8]);
      if (number < 1 || number > APPENDIX_COUNT) continue;
      add(spans, { kind: "text", text: text.slice(last, at) });
      add(spans, { kind: "appendix", at, number, label: m[7] });
      last = at + m[0].length;
      continue;
    }
    // A parenthesis of keys after a Bible book's name, or in a Bible passage unless the Quran is
    // named before it, is the Bible's; a key in brackets is Dr. Khalifa's citation of the Quran.
    if (
      m[4] !== undefined &&
      (BIBLE.test(text.slice(Math.max(0, at - 60), at + 1)) ||
        (bible && !QURAN_BEFORE.test(text.slice(0, at))))
    )
      continue;
    const cited = citation(m, at);
    if (!cited) continue;
    // The model sets a citation after a narrow or no-break space, or flush against a word; either
    // way it gets a plain space before it.
    const before = text.slice(last, at).replace(/[\u202f\u00a0]+$/, " ");
    add(spans, { kind: "text", text: /[^\s(]$/.test(before) ? `${before} ` : before });
    for (const s of cited) add(spans, s);
    last = at + m[0].length;
  }
  add(spans, { kind: "text", text: text.slice(last) });
  return spans;
}

const HEADING = /^#{1,6}\s+(.*)$/;
const ITEM = /^([-*•]|\d+[.)])\s+(.*)$/;

/**
 * The blocks of an answer, line by line: a `#` line is a heading whatever follows it; item lines
 * are a list, after a lead line too, numbered when their markers are; a blank line or a line of
 * another kind ends a paragraph, whose lines run on as one.
 */
export function blocksOf(text: string): Block[] {
  const blocks: Block[] = [];
  let lines: string[] = [];
  const close = () => {
    if (lines.length) blocks.push({ kind: "paragraph", text: lines.join(" ") });
    lines = [];
  };
  for (const raw of text.trim().split("\n")) {
    const line = raw.trim();
    const heading = HEADING.exec(line);
    const item = ITEM.exec(line);
    if (!line) close();
    else if (heading) {
      close();
      blocks.push({ kind: "heading", text: heading[1] ?? "" });
    } else if (item) {
      close();
      const ordered = /\d/.test(item[1] ?? "");
      const list = blocks.at(-1);
      // Items a blank line apart are still one list.
      if (list?.kind === "list" && list.ordered === ordered) list.items.push(item[2] ?? "");
      else blocks.push({ kind: "list", ordered, items: [item[2] ?? ""] });
    } else lines.push(line);
  }
  close();
  return blocks;
}

/**
 * A paragraph that is a citation and nothing else, "(20:71)", "(20:71-73)", "(2:255, 3:18)", or one
 * with the words its card marks after it in double quotes, `(20:71) "the words"`.
 */
const ALONE = new RegExp(
  String.raw`^\((${KEY}(?:\s*[,;]\s*${KEY})*)\)\.?(?:\s*["“”„«](.+)["“”»]\.?)?$`,
);

/** The verses a paragraph shows as cards, by key, and the words marked on the one that has them. */
export interface VerseCards {
  keys: string[];
  phrase?: string;
}

/**
 * The verses a paragraph shows as cards, by key, where it is a citation standing alone: how an
 * answer asks for a verse to be shown whole (the `cards` prompt). Null for any other paragraph,
 * for one that names a verse that does not exist, and for more verses than cards are drawn for
 * (`MAX_VERSE_CARDS`), each of which stays the link it reads as. The apps read it the same.
 */
export function verseCards(paragraph: string): VerseCards | null {
  const [, group, phrase] = ALONE.exec(paragraph.trim()) ?? [];
  if (!group) return null;
  const keys = new Set<string>();
  for (const [range] of group.matchAll(KEYS)) {
    const [chapter = 0, first = 0, last = first] = range.split(/[:-]/).map(Number);
    if (last < first || last - first >= MAX_VERSE_CARDS) return null;
    for (let verse = first; verse <= last; verse++) {
      if (!hasVerse(chapter, verse)) return null;
      keys.add(`${chapter}:${verse}`);
    }
  }
  return keys.size <= MAX_VERSE_CARDS ? { keys: [...keys], ...(phrase ? { phrase } : {}) } : null;
}

/** Every verse an answer shows as a card, in order, to be read before its card is drawn. */
export const cardsIn = (text: string): string[] =>
  blocksOf(text).flatMap((b) => (b.kind === "paragraph" ? (verseCards(b.text)?.keys ?? []) : []));

/** A last paragraph that is so far only the start of a citation, or one with at most its quoted words after it. */
const OPEN_CARD = /(?:^|\n[^\S\n]*\n)\s*\([\d:,;\s-]*(?:\)\.?\s*(?:["“”„«][^\n]*)?)?\s*$/;

/**
 * An answer still being written, without a citation it may be about to show as a card: the line
 * waits until what follows tells, so a card never begins as its key in parentheses.
 */
export const withoutOpenCard = (text: string): string => text.replace(OPEN_CARD, "");

/**
 * An answer as far as its first card whose verse is not read yet, so a card arrives with its words
 * in it and nothing after it is pushed down as they fill in.
 */
export function upToUnreadCard(text: string, read: ReadonlySet<string>): string {
  let at = 0;
  for (const part of text.split(/(\n[^\S\n]*\n)/)) {
    if (verseCards(part)?.keys.some((key) => !read.has(key))) return text.slice(0, at);
    at += part.length;
  }
  return text;
}

/** A line's runs as a reader sees them, the links as their text. */
export const spanText = (spans: Span[]): string =>
  spans
    .map((s) =>
      s.kind === "text"
        ? s.text
        : s.kind === "verse" || s.kind === "appendix" || s.kind === "work" || s.kind === "issue"
          ? s.label
          : s.kind === "link"
            ? s.href
            : s.kind === "note"
              ? ""
              : spanText(s.spans),
    )
    .join("");

/** An answer as plain text, a line per paragraph, heading and item, for a screen reader to say. */
export const plainOf = (text: string): string =>
  blocksOf(text)
    .flatMap((b) => (b.kind === "list" ? b.items : [b.text]))
    .map((line) => spanText(spansOf(line)))
    .join("\n");

/**
 * The source an issue named by its month stands for: of what the answer cites, the one whose name
 * ends in that month and year ("Submitters Perspective, November 2017"), the first where two do.
 */
export function issueSource<S extends { label: string }>(
  date: string,
  sources: Iterable<S>,
): S | undefined {
  const wanted = date.replace(/\s+/g, " ").toLowerCase();
  for (const source of sources) {
    if (source.label.toLowerCase().endsWith(wanted)) return source;
  }
  return undefined;
}
