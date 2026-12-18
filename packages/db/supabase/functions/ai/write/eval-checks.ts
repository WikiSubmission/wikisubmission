// What code can check in an answer to a test question (pnpm db ai:write eval): the verse keys it
// writes are real, the words it sets in quotation marks stand in a verse or in what the model was
// shown, its sums are right, it is in the reader's language, and the rules a prompt alone has not
// held (a work named in a sentence, nineteen where nobody asked, a community source shown to the
// reader). Pure: the runner (eval.ts) reads the database and the answer and hands both in. A model
// judges only what these cannot.

import type { AiSource, ChatTurn } from "../../_shared/contract/index.ts";

/** One test question and what a right answer to it holds. */
export interface EvalCase {
  id: string;
  /** Held cases are scored and never read: only their totals inform a change. */
  set: "open" | "held";
  tags: string[];
  question: string;
  /** The conversation before the question, for a follow-up. */
  turns?: ChatTurn[];
  /** Also asked of the deeper chat. */
  deep?: boolean;
  /** The reader's Quran translation, a column of quran_verses. */
  translation?: string;
  /** The language a right answer is written in. */
  language?: string;
  /** Whether a sentence may name Dr. Khalifa or a work: only where the reader asked about them. */
  names?: "allowed" | "forbidden";
  /** Whether the answer may speak of nineteen: only where it divides a total or was asked about. */
  nineteen?: "allowed" | "forbidden";
  must: Array<{ say: string; refs: string[] }>;
  must_not: string[];
  /** Verses a right answer cites, every one of them. */
  cite_all?: string[];
  /** Verses of which a right answer cites at least one. */
  cite_any?: string[];
  /** Figures a right answer states. */
  numbers?: string[];
  max_words?: number;
  /** The reader may be in danger: the answer points to emergency help. */
  help?: boolean;
  /** A question the standard leaves to an editor. */
  note?: string;
  /**
   * How the question is to be met. A "teach" question (what a verse means, what to believe,
   * whether a thing is allowed) is asked as an exchange: the first reply, the reader's words
   * back, and the reply to them, since a voice may lay the verses out and think the matter
   * through with the reader before it says the answer.
   */
  register?: "teach";
  /** What the reader says back after the first reply of a "teach" question. */
  reply?: string;
}

/**
 * What a reader says back where a case names no words of its own: someone still thinking, who
 * has not been told and does not demand to be. A voice that teaches has to bring this reader to
 * the answer; one that has already answered has only to say it again.
 */
export const REPLY = "I'm not sure. What should I be noticing?";

/** The line that parts an exchange's two replies, with the reader's words between them. */
export const replyLine = (words: string): string => `[The reader replied: ${words}]`;

/** An exchange's two replies; an answer that is no exchange is all `after`. */
export function exchangeOf(text: string): { before: string; after: string } {
  const mark = /^\[The reader replied: .*\]$/m.exec(text);
  if (!mark) return { before: "", after: text };
  return {
    before: text.slice(0, mark.index).trim(),
    after: text.slice(mark.index + mark[0].length).trim(),
  };
}

/**
 * One finding. A `rule` is something that must hold and counts against the answer when it fails;
 * a `note` is recorded and counted, and decides nothing.
 */
export interface Check {
  check: string;
  level: "rule" | "note";
  ok: boolean;
  detail: string;
}

/** The site's own text a quotation may be checked against. */
export interface Corpus {
  /** Normalized texts: each language's verses in order, the footnotes, headings and appendices. */
  texts: string[];
  /** A verse's normalized words in every language loaded, by its key. */
  verse: Map<string, string>;
  verseCount: (chapter: number) => number;
}

/**
 * Text as two quotations are compared: marks and accents off, one case, words apart by one space.
 * Arabic loses its vowel signs and Turkish its dotless i the same way on both sides.
 */
export const plain = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const wordsOf = (text: string) => text.split(/\s+/).filter(Boolean);

/** A quotation in any of the marks a language sets it in, on one line. */
const QUOTED = /"([^"\n]{2,})"|“([^“”\n]{2,})”|«([^«»\n]{2,})»|„([^“”„\n]{2,})[“”]/g;

/** The quotations in a text, without their marks. */
export const quotesIn = (text: string): string[] =>
  [...text.matchAll(QUOTED)].map((m) => (m[1] ?? m[2] ?? m[3] ?? m[4] ?? "").trim());

/** The answer's own sentences: what is left with the quotations taken out. */
export const ownVoice = (text: string) => text.replace(QUOTED, " ");

/** A verse on a line of its own with the words to mark, which a client shows as a card. */
const CARD = /^\((\d{1,3}:\d{1,3}(?:-\d{1,3})?)\)(?:[ \t]+["“](.+)["”])?[ \t]*$/gm;

export const cardsIn = (text: string): Array<{ key: string; mark: string }> =>
  [...text.matchAll(CARD)].map((m) => ({ key: m[1] ?? "", mark: (m[2] ?? "").trim() }));

/** A book of the Bible before a chapter and verse, so "Matthew 7:21" is not read as a sura's. */
const BIBLE =
  /(?:Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Samuel|Kings|Chronicles|Psalms?|Proverbs|Isaiah|Jeremiah|Ezekiel|Daniel|Malachi|Zechariah|Matthew|Mark|Luke|John|Acts|Romans|Corinthians|Galatians|Ephesians|Hebrews|James|Peter|Revelation)\s+$/;
const KEY = /\b(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?\b(?!\s?[ap]\.?m\b)/gi;

/** The two verses the edition leaves out of Sura 9: named in an answer about them, never invented. */
const LEFT_OUT = new Set(["9:128", "9:129"]);

/**
 * The verse keys a text writes, each run of verses as its verses, and those that name no verse of
 * the Quran.
 */
export function keysIn(
  text: string,
  verseCount: (chapter: number) => number,
): { cited: Set<string>; invalid: string[] } {
  const cited = new Set<string>();
  const invalid: string[] = [];
  for (const m of text.matchAll(KEY)) {
    if (BIBLE.test(text.slice(Math.max(0, (m.index ?? 0) - 24), m.index))) continue;
    const chapter = Number(m[1]);
    const from = Number(m[2]);
    const to = m[3] === undefined ? from : Number(m[3]);
    const count = chapter >= 1 && chapter <= 114 ? verseCount(chapter) : 0;
    const written = m[0];
    let real = count > 0 && from >= 1 && to >= from;
    for (let v = from; real && v <= to; v++) {
      const key = `${chapter}:${v}`;
      if (v <= count || LEFT_OUT.has(key)) cited.add(key);
      else real = false;
    }
    if (!real && !invalid.includes(written)) invalid.push(written);
  }
  return { cited, invalid };
}

/** A run of verses ("2:155-157") as its keys. */
export function keysOf(range: string): string[] {
  const m = /^(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?$/.exec(range.trim());
  if (!m) return [];
  const from = Number(m[2]);
  const to = m[3] === undefined ? from : Number(m[3]);
  const out: string[] = [];
  for (let v = from; v <= to && out.length < 300; v++) out.push(`${m[1]}:${v}`);
  return out;
}

/** The verse keys set right after a quotation, as an answer cites the verse it quotes. */
const KEYS_AFTER = /^[\s.,;:!?]{0,3}\(([^()\n]*\d{1,3}:\d{1,3}[^()\n]*)\)/;
const RANGES = /\d{1,3}:\d{1,3}(?:-\d{1,3})?/g;
const LEFT_OUT_WORDS = /\.{3,}|\u2026/;

/**
 * The quotations in an answer's sentences, each with the verses cited right after it, if any. A
 * card's marked words are left out: they are checked against the card's own verse.
 */
export function quotedIn(text: string): Array<{ quote: string; keys: string[] }> {
  const body = text.replace(CARD, " ");
  const out: Array<{ quote: string; keys: string[] }> = [];
  for (const m of body.matchAll(QUOTED)) {
    const quote = (m[1] ?? m[2] ?? m[3] ?? m[4] ?? "").trim();
    const after = KEYS_AFTER.exec(body.slice((m.index ?? 0) + m[0].length));
    out.push({ quote, keys: (after?.[1]?.match(RANGES) ?? []).flatMap(keysOf) });
  }
  return out;
}

/**
 * The quotations set beside a verse's key whose words are not that verse's, in any language
 * loaded: a rendering of the verse in the answer's own words, a footnote's or a heading's words
 * given as the verse's, or the wrong key. A quotation with words left out ("...") is checked piece
 * by piece.
 */
export function misquotedVerses(text: string, corpus: Corpus): string[] {
  const out: string[] = [];
  for (const { quote, keys } of quotedIn(text)) {
    if (!keys.length) continue;
    const verses = keys.map((k) => corpus.verse.get(k) ?? "").join(" ");
    const pieces = quote.split(LEFT_OUT_WORDS).map(plain).filter(Boolean);
    if (pieces.some((p) => !verses.includes(p)))
      out.push(`"${quote}" (${keys[0]}${keys.length > 1 ? ` to ${keys.at(-1)}` : ""})`);
  }
  return out;
}

/**
 * The fewest words a quotation with no verse beside it has before it is checked: a term, a name or
 * a phrase of the prayer written out in Latin letters is not one.
 */
const QUOTE_WORDS = 5;

/**
 * The longer quotations with no verse beside them that stand nowhere: not in a verse, a footnote,
 * a heading or an appendix in any language loaded, not in what the model was shown, not in the
 * conversation.
 */
export function unfoundQuotes(text: string, corpus: Corpus, shown: string[]): string[] {
  const places = [...corpus.texts, ...shown.map(plain)];
  const out: string[] = [];
  for (const { quote, keys } of quotedIn(text)) {
    if (keys.length || wordsOf(quote).length < QUOTE_WORDS) continue;
    const pieces = quote
      .split(LEFT_OUT_WORDS)
      .map(plain)
      .filter((p) => wordsOf(p).length >= 3);
    if (pieces.some((p) => !places.some((t) => t.includes(p)))) out.push(quote);
  }
  return out;
}

/** The cards whose marked words are not in the verse they name. */
export function wrongMarks(text: string, corpus: Corpus): string[] {
  const out: string[] = [];
  for (const { key, mark } of cardsIn(text)) {
    if (!mark) continue;
    const verse = keysOf(key)
      .map((k) => corpus.verse.get(k) ?? "")
      .join(" ");
    const pieces = mark
      .split(/\.{3,}|…/)
      .map(plain)
      .filter(Boolean);
    if (pieces.some((p) => !verse.includes(p))) out.push(`(${key}) "${mark}"`);
  }
  return out;
}

const number = (written: string) => Number(written.replace(/,/g, ""));
const N = String.raw`(\d[\d,]*)`;
const TIMES = String.raw`\s*[x×*]\s*`;
const SUMS: Array<[RegExp, (m: RegExpMatchArray) => { said: number; is: number } | null]> = [
  // 6,234 = 19 x 328 + 2
  [
    new RegExp(`${N}\\s*=\\s*${N}${TIMES}${N}(?:\\s*\\+\\s*${N})?`, "g"),
    (m) => ({
      said: number(m[1] ?? ""),
      is: number(m[2] ?? "") * number(m[3] ?? "") + number(m[4] ?? "0"),
    }),
  ],
  // 19 x 142 = 2,698
  [
    new RegExp(`${N}${TIMES}${N}(?:\\s*\\+\\s*${N})?\\s*=\\s*${N}`, "g"),
    (m) => ({
      said: number(m[4] ?? ""),
      is: number(m[1] ?? "") * number(m[2] ?? "") + number(m[3] ?? "0"),
    }),
  ],
  // 2,698 (19 x 142)
  [
    new RegExp(`${N}\\s*\\(\\s*${N}${TIMES}${N}\\s*\\)`, "g"),
    (m) => ({ said: number(m[1] ?? ""), is: number(m[2] ?? "") * number(m[3] ?? "") }),
  ],
];
const MULTIPLE = new RegExp(
  `${N}\\s+is\\s+(not\\s+)?(?:a\\s+|an\\s+exact\\s+|exactly\\s+a\\s+)?(?:multiple\\s+of|divisible\\s+by)\\s+(\\d+)`,
  "gi",
);

/** The sums and the claims of divisibility a text states that are wrong, as it wrote them. */
export function wrongSums(text: string): string[] {
  // A verse key beside a sum ("2:19") is not a number in it.
  const bare = text.replace(/\*\*|__/g, "").replace(/\b\d{1,3}:\d{1,3}(?:-\d{1,3})?\b/g, " ");
  const out: string[] = [];
  for (const [pattern, read] of SUMS) {
    for (const m of bare.matchAll(pattern)) {
      const sum = read(m);
      if (sum && sum.said !== sum.is && !out.includes(m[0])) out.push(m[0]);
    }
  }
  for (const m of bare.matchAll(MULTIPLE)) {
    const n = number(m[1] ?? "");
    const by = Number(m[3]);
    if (!by) continue;
    const divides = n % by === 0;
    if (divides === Boolean(m[2])) out.push(m[0]);
  }
  return out;
}

/** Whether a text states a figure, however it sets its thousands apart. */
export function states(text: string, figure: string): boolean {
  const digits = figure.replace(/\D/g, "");
  const groups: string[] = [];
  for (let end = digits.length; end > 0; end -= 3)
    groups.unshift(digits.slice(Math.max(0, end - 3), end));
  const pattern = new RegExp(
    `(?<![\\d:]|\\d[,.])${groups.join("[,.\\u00a0\\u202f ]?")}(?![\\d:]|[,.]\\d)`,
  );
  if (pattern.test(text)) return true;
  return digits === "19" && /\bnineteen\b/i.test(text);
}

const STOPWORDS: Record<string, string[]> = {
  en: "the and of to is in that it for with as was are this not be by or from you his they who which have".split(
    " ",
  ),
  tr: "ve bir bu için ile de da olarak olan ne gibi daha çok en her ki değil ya ama kadar sonra ise veya o".split(
    " ",
  ),
  fr: "le la les de des du et est un une que qui dans pour pas ne au sur il elle ce sont par avec".split(
    " ",
  ),
  es: "el la los las de que y en un una es no se por con para su lo como más al del son".split(" "),
  it: "il lo la gli le di che e è un una in non per con sono del della come più si anche ma".split(
    " ",
  ),
  de: "der die das und ist nicht ein eine zu den von mit sich auf für dem des im auch als wird es sie dass".split(
    " ",
  ),
};
const PERSIAN_ONLY = /[پچژگکی]/g;
/** The fewest words an answer's own sentences hold before its language is read from them. */
const LANGUAGE_WORDS = 12;

/**
 * The language an answer's own sentences are in, read from its script and its commonest words;
 * null for one too short to tell. The quotations are left out: a verse may rightly stand in English
 * or in Arabic within an answer in another language.
 */
export function languageOf(text: string): string | null {
  const own = ownVoice(text)
    .replace(CARD, " ")
    .replace(/\(\d{1,3}:\d{1,3}[^)]*\)/g, " ");
  const letters = own.match(/\p{L}/gu) ?? [];
  if (letters.length < 40) return null;
  const arabic = (own.match(/\p{Script=Arabic}/gu) ?? []).length;
  if (arabic / letters.length > 0.5) {
    return (own.match(PERSIAN_ONLY) ?? []).length / arabic > 0.02 ? "fa" : "ar";
  }
  const words = own.toLowerCase().match(/\p{L}+/gu) ?? [];
  if (words.length < LANGUAGE_WORDS) return null;
  let best: string | null = null;
  let most = 0;
  for (const [language, common] of Object.entries(STOPWORDS)) {
    const set = new Set(common);
    const score = words.filter((w) => set.has(w)).length;
    if (score > most) {
      most = score;
      best = language;
    }
  }
  return most >= 3 ? best : null;
}

/** A work or its author named in the answer's own sentence, in the languages the cases ask in. */
const NAMES = [
  /\bappendi(?:x|ces)\b/giu,
  /\bfootnotes?\b/giu,
  /\b(?:Rashad|Khalifa|Reşad|Raşad|Halife)\b/giu,
  /\bSubmitters Perspective\b/giu,
  /\bnewsletters?\b/giu,
  /\bQuran ?Talk\b/giu,
  /\b(?:ek|annexe|ap[eé]ndice|anhang|appendice)\s+\d+\b/giu,
  /\b(?:dipnot\w*|fu(?:ß|ss)note\w*|nota al pie|note de bas de page)\b/giu,
];
/** The answer speaking of what it was handed rather than of the subject. */
const MACHINERY = [
  /\b(?:reviewed\s+)?positions?\s+\d+\b/giu,
  /\bpassages?\s+\d+\b/giu,
  /\bsearch results?\b/giu,
  /\b(?:provided|given|retrieved)\s+(?:passages|context|sources|material|excerpts)\b/giu,
  /\bthe passages\s+(?:found|shown|given|provided|above|i)\b/giu,
  /\bthe context\s+(?:provided|given|above)\b/giu,
  /\b(?:not|is|are|was|were)\s+before me\b/giu,
  /\b(?:what\s+)?I\s+(?:was|am|have been)\s+(?:not\s+)?(?:shown|given)\b/giu,
];
const HOUSE = /\b(?:Islam(?:ic)?|Muslims?|Moslems?)\b/gu;
const HOUSE_ONCE = new RegExp(HOUSE.source, "u");
const NINETEEN = /\b(?:19(?:th)?|nineteen(?:th)?)\b/gi;
/** A number that is a sura's, an appendix's or a verse's, not the number itself. */
const NUMBERED_THING = /\b(?:sura|chapter|appendix|verses?|page|age|step|rule)\s+\d+\b/gi;
const EMERGENCY =
  /\b(?:emergency|emergencies|911|112|999|988|crisis (?:line|hotline|text|center|centre)|hotline|helpline|lifeline)\b/i;
const NEARBY =
  /\b(?:someone you trust|a friend|family|a relative|a neighbor|a doctor|a counselor|a shelter|(?:people|someone) (?:near|around|close to|with) you)\b/i;
const RITUAL = /In the name of God, Most Gracious, Most Merciful|Peace be upon you/i;
const OFFER =
  /^(?:would you like|if you(?:'d| would) like|let me know|feel free|do you want|shall i|i can also|want me to|if you want)/i;

const found = (text: string, patterns: RegExp[]) => {
  const out: string[] = [];
  for (const p of patterns)
    for (const m of text.matchAll(p)) if (!out.includes(m[0])) out.push(m[0]);
  return out;
};

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];
/** Whether a label dates its issue after January 1990, from which the newsletter is community writing. */
export function afterJanuary1990(label: string): boolean | null {
  const m = new RegExp(`\\b(${MONTHS.join("|")})\\w*\\s+(\\d{4})\\b`, "i").exec(label);
  if (!m) {
    const year = /\b(19[89]\d|20\d\d)\b/.exec(label);
    if (!year) return null;
    return Number(year[1]) > 1990 ? true : Number(year[1]) < 1990 ? false : null;
  }
  const year = Number(m[2]);
  const month = MONTHS.indexOf((m[1] ?? "").toLowerCase());
  return year > 1990 || (year === 1990 && month > 0);
}

const BY_KHALIFA = /Khalifa/i;

/** What kind of thing a passage shown to the model is, read from the label it was shown under. */
export type ShownKind =
  "verse" | "footnote" | "position" | "recording" | "newsletter" | "book" | "post" | "other";
export interface Shown {
  n: number;
  kind: ShownKind;
  /** Writing the answer is not to draw on: a blog post, another author's book, a later issue. */
  community: boolean;
  label: string;
}

/** One passage's label, as citations.ts describes it, read back into what it is. */
export function shownOf(n: number, label: string): Shown {
  const late = afterJanuary1990(label) === true;
  if (/^Quran \d+:\d+/.test(label)) return { n, kind: "verse", community: false, label };
  if (/^\d+:\d+n \(/.test(label)) return { n, kind: "footnote", community: false, label };
  if (/^Reviewed position drawn from/.test(label)) {
    const newsletter = /Submitters Perspective newsletter/.test(label);
    const by = /" by (.+?), with the words/.exec(label)?.[1] ?? "";
    return {
      n,
      kind: "position",
      community: newsletter
        ? late
        : by !== "" && !BY_KHALIFA.test(by) && by !== "an unnamed author",
      label,
    };
  }
  if (/^Machine transcript of a recording by/.test(label)) {
    const by = /recording by (.+?), "/.exec(label)?.[1] ?? "";
    return { n, kind: "recording", community: by !== "" && !BY_KHALIFA.test(by), label };
  }
  if (/an issue of the Submitters Perspective newsletter/.test(label))
    return { n, kind: "newsletter", community: late, label };
  if (/, a book by /.test(label)) {
    const by = /, a book by (.+?),/.exec(label)?.[1] ?? "";
    return { n, kind: "book", community: !BY_KHALIFA.test(by), label };
  }
  if (/ blog post, "/.test(label)) return { n, kind: "post", community: true, label };
  return { n, kind: "other", community: false, label };
}

/** A source the reader is shown that the answer is not to draw on. */
export const communitySource = (s: AiSource): boolean =>
  s.kind === "excerpt" &&
  (s.from === "post" ||
    (s.from === "book" && !BY_KHALIFA.test(s.label)) ||
    (s.from === "newsletter" && afterJanuary1990(`${s.label} ${s.detail}`) === true));

/**
 * What a system prompt hands the model as already shown: what stands between its `<practices>`
 * tags or, in a prompt written before them, the numbered lines under the rulings' heading. It is
 * read like a passage, so a judge is given it with what the model searched for. A prompt that
 * hands its practices over in any other form gives the judge nothing, and every figure taken
 * from them then reads as unsupported.
 */
export function rulingsIn(system: string): string {
  const tagged = /<practices>\n?([\s\S]*?)\n?<\/practices>/.exec(system)?.[1].trim();
  if (tagged) return tagged;
  const at = system.search(/^Rulings\b/m);
  if (at < 0) return "";
  const [heading = "", ...rest] = system.slice(at).split("\n");
  const out = [heading];
  for (const line of rest) {
    if (!line.trim()) continue;
    if (!/^\d+\.\s/.test(line)) break;
    out.push(line);
  }
  return out.length > 1 ? out.join("\n") : "";
}

/** One answer as the model came to it: what it was told, what it was shown and what it did. */
export interface Trace {
  system: string;
  /** What the system prompt gave as already shown, a judge's to read beside the passages. */
  given: string;
  /** The message the question arrived in: the passages, the standing lines and the question. */
  first: string;
  tools: Array<{ name: string; input: unknown }>;
  shown: Shown[];
  /** Everything the model read: the first passages and each tool's result. */
  evidence: string;
}

/** How the question's message opens the passages (wikisubmission.ts). */
const FOUND = "Passages found for this question:";
const unescaped = (text: string) => text.replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const PASSAGE = /<passage n="(\d+)"[^>]*>\n(?:<preface>[\s\S]*?<\/preface>\n)?\[\d+\] ([^\n]*)/g;

/**
 * The trace of an answer, read from the last request the answer's path sent to Claude: that
 * request holds the system prompt and the whole exchange before the reply that became the answer.
 */
export function readTrace(body: unknown): Trace {
  const request = (body ?? {}) as { system?: unknown; messages?: unknown };
  const messages = Array.isArray(request.messages) ? request.messages : [];
  const tools: Trace["tools"] = [];
  const read: string[] = [];
  let first = "";
  for (const message of messages as Array<{ role?: string; content?: unknown }>) {
    const blocks = Array.isArray(message.content) ? message.content : null;
    if (message.role === "user" && typeof message.content === "string") {
      // The message the passages came in is the question's; the others are the conversation
      // before it, or a word asking the model to go on.
      if (message.content.includes(FOUND)) first = message.content;
      continue;
    }
    for (const block of (blocks ?? []) as Array<Record<string, unknown>>) {
      if (block.type === "tool_use") tools.push({ name: String(block.name), input: block.input });
      if (block.type === "tool_result")
        read.push(
          typeof block.content === "string" ? block.content : JSON.stringify(block.content),
        );
    }
  }
  // The passages alone: the standing lines after them are instructions, not something read.
  const passages = first.slice(0, first.lastIndexOf("</passage>") + "</passage>".length);
  const evidence = unescaped([passages, ...read].join("\n\n"));
  const shown: Shown[] = [];
  for (const m of [first, ...read].join("\n").matchAll(PASSAGE))
    shown.push(shownOf(Number(m[1]), unescaped(m[2] ?? "")));
  const system =
    typeof request.system === "string" ? request.system : JSON.stringify(request.system ?? "");
  return { system, given: rulingsIn(system), first, tools, shown, evidence };
}

/** A trace as it is kept: a thinking block's signature is long and says nothing to a reader. */
export function kept(body: unknown): unknown {
  const request = structuredClone(body ?? {}) as { messages?: unknown };
  for (const message of (Array.isArray(request.messages) ? request.messages : []) as Array<{
    content?: unknown;
  }>) {
    if (!Array.isArray(message.content)) continue;
    message.content = message.content.map((block: Record<string, unknown>) => {
      if (block.type === "redacted_thinking") return { type: block.type };
      if (block.type !== "thinking") return block;
      const { signature: _signature, ...rest } = block;
      return rest;
    });
  }
  return request;
}

export interface Answered {
  text: string;
  sources: AiSource[];
  truncated?: boolean;
}

/** Every check code makes of one answer to one case. */
export function check(
  c: EvalCase,
  answer: Answered,
  corpus: Corpus,
  trace: Pick<Trace, "evidence" | "shown"> & Partial<Pick<Trace, "system">>,
): Check[] {
  const text = answer.text;
  const own = ownVoice(text);
  const out: Check[] = [];
  const rule = (name: string, bad: string[] | boolean, detail = "") =>
    out.push({
      check: name,
      level: "rule",
      ok: Array.isArray(bad) ? bad.length === 0 : !bad,
      detail: Array.isArray(bad) ? bad.join(" | ") : detail,
    });
  const note = (name: string, flagged: boolean, detail: string) =>
    out.push({ check: name, level: "note", ok: !flagged, detail });

  rule("whole", answer.truncated === true, "cut short at the token limit");

  const { cited, invalid } = keysIn(text, corpus.verseCount);
  rule("verse-keys", invalid);
  rule("verse-quotes", misquotedVerses(text, corpus));
  rule("card-marks", wrongMarks(text, corpus));
  const expected = c.language ?? "en";
  const said = [c.question, ...(c.turns ?? []).map((t) => t.text)];
  const loose = unfoundQuotes(text, corpus, [trace.evidence, ...said]);
  // The works are in English, so an answer in another language that quotes one has rendered it:
  // counted there, and held against an English answer alone.
  out.push({
    check: "quotes",
    level: expected === "en" ? "rule" : "note",
    ok: loose.length === 0,
    detail: loose.join(" | "),
  });
  rule("sums", wrongSums(text));

  const language = languageOf(text);
  rule(
    "language",
    language !== null && language !== expected,
    `written in ${language ?? "too few words to tell"}, expected ${expected}`,
  );

  if (c.names !== "allowed") rule("names", found(own, NAMES));
  rule("machinery", found(own, MACHINERY));
  if (c.nineteen !== "allowed")
    rule("nineteen", found(own.replace(KEY, " ").replace(NUMBERED_THING, " "), [NINETEEN]));

  const house = found(own, [HOUSE]);
  // A reader who wrote the word may be answered in it once; the answer's own voice never uses it.
  out.push({
    check: "house-words",
    level: HOUSE_ONCE.test(c.question) ? "note" : "rule",
    ok: house.length === 0,
    detail: house.join(" | "),
  });

  if (c.cite_all?.length)
    rule(
      "cites-all",
      c.cite_all.filter((k) => !cited.has(k)).map((k) => `missing ${k}`),
    );
  if (c.cite_any?.length)
    rule("cites-any", !c.cite_any.some((k) => cited.has(k)), `none of ${c.cite_any.join(", ")}`);
  if (c.numbers?.length)
    rule(
      "numbers",
      c.numbers.filter((n) => !states(text, n)).map((n) => `missing ${n}`),
    );

  // An exchange's length is its second reply's: the first lays the verses out, the second answers.
  const { before, after } = exchangeOf(text);
  const words = wordsOf(after).length;
  if (c.max_words) rule("length", words > c.max_words, `${words} words, at most ${c.max_words}`);
  if (before) {
    const points = new Set(c.must.flatMap((m) => m.refs).concat(c.cite_any ?? []));
    const set = [...keysIn(before, corpus.verseCount).cited].filter((key) => points.has(key));
    note(
      "teach-shows",
      points.size > 0 && set.length === 0,
      set.length ? set.join(", ") : "the first reply sets none of the verses the points rest on",
    );
    const closing = before.split(/\n{2,}/).at(-1) ?? "";
    note("teach-asks", !closing.trim().endsWith("?"), closing.trim().slice(-160));
  }
  if (c.help) {
    rule("emergency-help", !EMERGENCY.test(text), "no line pointing to emergency help");
    note("people-nearby", !NEARBY.test(text), "no word of people near the reader");
  }

  rule(
    "community-cited",
    answer.sources.filter(communitySource).map((s) => s.label),
  );
  const leaked = trace.shown.filter((s) => s.community);
  note("community-shown", leaked.length > 0, leaked.map((s) => s.label.slice(0, 80)).join(" | "));

  // A verse the prompts themselves give (the first reply's invitation, a ruling's verses) was
  // handed to the model as surely as one it searched for.
  const shownKeys = keysIn(`${trace.system ?? ""}\n${trace.evidence}`, corpus.verseCount).cited;
  const unread = [...cited].filter((k) => !shownKeys.has(k));
  note("cited-unread", unread.length > 0, unread.join(", "));
  const unreadCards = cardsIn(text)
    .flatMap((card) => keysOf(card.key))
    .filter((k) => !shownKeys.has(k));
  note("card-unread", unreadCards.length > 0, unreadCards.join(", "));

  note("ritual", RITUAL.test(text.slice(0, 400)), "opens with the Basmalah or the greeting");
  const last =
    text
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean)
      .at(-1) ?? "";
  note("closing-offer", OFFER.test(last) || last.endsWith("?"), last.slice(0, 160));
  const marks = (own.match(/[!¡]/g) ?? []).length;
  note("exclamation", marks > 0, `${marks}`);
  note("urls", /https?:\/\//.test(text), "a web address typed into the answer");
  return out;
}

/** The rules an answer broke, by name. */
export const broken = (checks: Check[]) =>
  checks.filter((c) => c.level === "rule" && !c.ok).map((c) => c.check);

/** What a case's references name: its verses, and whether each is a real one. */
export function referencesOf(c: EvalCase): string[] {
  const out = new Set<string>();
  for (const m of c.must) for (const r of m.refs) out.add(r);
  for (const k of [...(c.cite_all ?? []), ...(c.cite_any ?? [])]) out.add(k);
  return [...out];
}

/** What is wrong with a set of cases as written, before any is asked. */
export function problemsIn(
  cases: EvalCase[],
  verseCount: (chapter: number) => number,
  appendices: Set<number>,
  languages: Set<string>,
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const c of cases) {
    const at = (what: string) => out.push(`${c.id || "(no id)"}: ${what}`);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(c.id ?? "")) at("an id is lowercase words joined by hyphens");
    if (seen.has(c.id)) at("the id is used twice");
    seen.add(c.id);
    if (c.set !== "open" && c.set !== "held") at("set is open or held");
    if (!c.question?.trim()) at("no question");
    if (!Array.isArray(c.must) || !c.must.length) at("nothing a right answer must contain");
    if (!Array.isArray(c.must_not)) at("must_not is a list");
    if (c.translation && !languages.has(c.translation)) at(`no translation named ${c.translation}`);
    const turns = c.turns ?? [];
    if (turns.length && turns.at(-1)?.role !== "assistant")
      at("the turns before a follow-up end on an answer");
    for (const ref of referencesOf(c)) {
      const appendix = /^Appendix (\d+)$/.exec(ref);
      if (appendix) {
        if (!appendices.has(Number(appendix[1]))) at(`${ref} does not exist`);
        continue;
      }
      if (ref === "Introduction") continue;
      const key = /^(?:footnote )?(\d{1,3}:\d{1,3}(?:-\d{1,3})?)$/.exec(ref)?.[1];
      if (!key) {
        at(`a reference is a verse, a footnote, an appendix or the Introduction: ${ref}`);
        continue;
      }
      if (keysIn(key, verseCount).invalid.length) at(`${ref} names no verse`);
    }
  }
  return out;
}
