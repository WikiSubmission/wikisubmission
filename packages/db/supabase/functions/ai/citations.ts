// How an answer cites and is read: a passage as Claude is shown it, the citations and verse keys
// read back out of the text into its sources, the names of works linked where a sentence names
// them, and the cleaning a reader's copy gets. Pure: the answer (wikisubmission.ts) and the
// writer that streams it (writer.ts) call these; nothing here reaches the network.
import type { AiSource } from "../_shared/contract/index.ts";
import { namesOf } from "./library/kinds.ts";
import { type LibraryPassage, passageSource } from "./library/search.ts";

/** A book passage's author, as its document records it. */
export const author = (p: LibraryPassage) =>
  typeof p.documentMeta.author === "string" && p.documentMeta.author.trim()
    ? p.documentMeta.author
    : "an unnamed author";

/**
 * Text set inside a passage block. Library text is written by many hands, a community blog's
 * included, so a "</passage>" in it must not end the block and make what follows read as the
 * conversation.
 */
export const inert = (text: string) => text.replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * A passage as Claude reads it: its number, what and where it is, then its text, in a block that
 * marks it as material rather than as part of the conversation. A label says what a passage is and
 * whose words it holds, and never tells the answer to credit it: read on every passage, "credited
 * by its issue" outweighed the standing rule that a sentence leads with its point, and answers
 * opened on the issue. `beside` is a line set under its text: a verse in the reader's translation.
 */
export function describe(p: LibraryPassage, n: number, beside = ""): string {
  const where =
    p.kind === "quran"
      ? p.meta.footnote
        ? `The translation's footnote to ${p.locator} (${p.title}): commentary, not the verse's words`
        : `Quran ${p.locator} (${p.title})`
      : p.kind === "positions"
        ? p.documentMeta.format === "newsletter"
          ? `Reviewed position drawn from "${p.title}", an issue of the Submitters Perspective newsletter, with the words that establish it: the newsletter's words, not Dr. Khalifa's`
          : `Reviewed position drawn from "${p.title}"${author(p) ? ` by ${author(p)}` : ""}, with the words that establish it`
        : p.kind === "recording"
          ? `Machine transcript of a recording by ${author(p)}, "${p.title}", at ${p.locator}`
          : p.kind === "newsletter"
            ? `${p.title}, ${p.locator}: an issue of the Submitters Perspective newsletter, which printed other writers beside him; its words are the newsletter's, not Dr. Khalifa's`
            : p.kind === "book"
              ? `"${p.title}", a book by ${author(p)}, ${p.locator}`
              : p.kind === "post"
                ? `${String(p.documentMeta.blog ?? "Blog")} blog post, "${p.title}"`
                : `${p.title}${p.locator ? `, ${p.locator}` : ""}`;
  const source = namesOf(p.kind).passage;
  const by = p.kind === "book" ? ` author="${inert(author(p)).replace(/"/g, "&quot;")}"` : "";
  // The work's description is what readers are shown, so it is not guidance and is not passed on
  // as any. What the editors want kept in mind is the preface, which is said apart from the work's
  // own text and which the standing instructions tell the model to follow.
  const preface = p.preface ? `<preface>${inert(p.preface)}</preface>\n` : "";
  return `<passage n="${n}" source="${source}"${by}>\n${preface}${inert(`[${n}] ${where}\n${p.body}`)}${beside ? `\n${beside}` : ""}\n</passage>`;
}

/**
 * A parenthesis of verse keys: (2:255), (2:255-257), (4:29, 17:33). Or one key in square
 * brackets, [2:255], which the model sometimes writes and the site links as a citation, so it is
 * a source here too.
 */
const VERSES =
  /\((\d{1,3}:\d{1,3}(?:-\d{1,3})?(?:\s*[,;]\s*\d{1,3}:\d{1,3}(?:-\d{1,3})?)*)\)|\[(\d{1,3}:\d{1,3}(?:-\d{1,3})?)\]/g;
const KEY = /(\d{1,3}):(\d{1,3})/g;
/**
 * A footnote cited by its verse, as a model sometimes writes it: [11:46 footnote], (2:1,
 * footnote), (footnote 12:9), (footnote to 12:42). The reader is given the verse, whose footnote
 * opens with it.
 */
const FOOTNOTED =
  /[[(](?:footnotes?\s+(?:to\s+)?(\d{1,3}:\d{1,3}(?:-\d{1,3})?)|(\d{1,3}:\d{1,3}(?:-\d{1,3})?),?\s+footnotes?)[\])]/gi;
/**
 * Up to three digits: a long chat that searches often numbers past 99. Brackets side by side
 * ("[1][2]", "[3] [5]") are one run, so their notes are set apart once and a source two passages
 * share is numbered once.
 */
const NUMBERED = /\s?\[\d{1,3}(?:\s*,\s*\d{1,3})*\](?:\s*\[\d{1,3}(?:\s*,\s*\d{1,3})*\])*/g;
/**
 * A note the model sometimes writes to itself about a verse it was not shown, with a key it does
 * not know: "(2:? is not shown here, so I will rely on ...)". Never the reader's to see.
 */
/**
 * A reference a model puts in square brackets with words, "[74:30 footnote, Appendix 1]": never a
 * passage's number, a bare verse key (which the site links as it stands) nor a link's text. Its verses stand in parentheses, where a reader can open
 * them; the rest is dropped, since only a number can open a passage.
 */
const STRAY = /\s?\[([^\]\n]*\b(?:appendix|appendices|footnotes?)\b[^\]\n]*)\](?!\()/gi;
const VERSE_RANGE = /\d{1,3}:\d{1,3}(?:-\d{1,3})?/g;

const UNKNOWN_KEY_NOTE = /\s?\([^()\n]*\b\d{1,3}:\?[^()\n]*\)/g;

/** The superscript digits a footnote is written in, so a reader without footnotes still sees a number. */
const SUPERSCRIPT = [
  "\u2070",
  "\u00b9",
  "\u00b2",
  "\u00b3",
  "\u2074",
  "\u2075",
  "\u2076",
  "\u2077",
  "\u2078",
  "\u2079",
];
export const superscript = (n: number) =>
  String(n)
    .split("")
    .map((d) => SUPERSCRIPT[Number(d)])
    .join("");
/** Between two footnotes on one claim, so they read as two numbers and not one. */
export const NOTE_GAP = "\u202f";

/**
 * The text as a reader sees it, and what it cited. A library passage's number becomes a footnote:
 * a superscript number where the model wrote it, the same number for every mention of one source,
 * numbered in the order the sources first appear, and the sources list carries each its number
 * (`footnote`), so the claim is stated plainly and the source is a tap away. A reader on a build
 * that knows no footnotes still sees the number beside the claim. A number outside the passages
 * given, or a private passage's, is dropped; verses are read from their keys, and a key is kept
 * only if it names a verse that exists.
 */
export function readCitations(
  text: string,
  passages: LibraryPassage[],
  verseCount: (chapter: number) => number,
): { text: string; sources: AiSource[] } {
  const footnoted = text
    .replace(UNKNOWN_KEY_NOTE, "")
    .replace(FOOTNOTED, (_, before?: string, after?: string) => `(${before ?? after})`)
    .replace(STRAY, (_, inside: string) => {
      const keys = inside.match(VERSE_RANGE);
      return keys ? ` (${keys.join(", ")})` : "";
    });
  // Each public source by its key, numbered as it first appears.
  const noted: Array<{ key: string; source: AiSource }> = [];
  const noteOf = (p: LibraryPassage) => {
    const source = passageSource(p);
    const key = sourceKey(source);
    let at = noted.findIndex((n) => n.key === key);
    if (at < 0) at = noted.push({ key, source }) - 1;
    return at + 1;
  };
  const clean = footnoted.replace(NUMBERED, (run: string) => {
    const notes: number[] = [];
    for (const n of (run.match(/\d{1,3}/g) ?? []).map(Number)) {
      const p = passages[n - 1];
      // A private source informs the answer but is never shown to a reader, nor its number.
      if (!p?.public) continue;
      const note = noteOf(p);
      if (!notes.includes(note)) notes.push(note);
    }
    return notes.map(superscript).join(NOTE_GAP);
  });
  const sources: AiSource[] = [];
  // Two places in one document are two sources: a sermon cited at two minutes links both. A
  // verse cited by its key and its footnote cited by number are one: the verse keeps its place
  // in the list and takes the number, so the note beside the claim finds it.
  const add = (s: AiSource) => {
    const key = sourceKey(s);
    const at = sources.findIndex((x) => sourceKey(x) === key);
    if (at < 0) {
      sources.push(s);
      return;
    }
    const kept = sources[at];
    if (kept && kept.footnote === undefined && s.footnote !== undefined) {
      sources[at] = {
        ...kept,
        ...("note" in s && s.note ? { note: true as const } : {}),
        footnote: s.footnote,
      };
    }
  };
  for (const group of clean.matchAll(VERSES)) {
    for (const m of (group[1] ?? group[2] ?? "").matchAll(KEY)) {
      const chapter = Number(m[1]);
      const verse = Number(m[2]);
      if (verse >= 1 && verse <= verseCount(chapter)) {
        const evidence = passages.find(
          (p) => p.kind === "quran" && Number(p.meta.chapter) === chapter,
        );
        add({
          kind: "verse",
          label: `${chapter}:${verse}`,
          chapter,
          verse,
          ...(evidence?.documentMeta.library_work
            ? { work: String(evidence.documentMeta.library_work) }
            : {}),
        });
      }
    }
  }
  for (const [i, n] of noted.entries()) add({ ...n.source, footnote: i + 1 });
  return { text: undashed(clean).trim(), sources };
}

/** A source's identity in a list: two places in one document are two sources. */
const sourceKey = (s: AiSource) => `${s.kind}:${s.label}:${"detail" in s ? s.detail : ""}`;

/**
 * Marks an answer whose model was given a passage the public may not read, the first search's or
 * one a tool found, so a saved copy is withheld from anyone who cannot read it.
 */
export const privateMark = (given: ReadonlyArray<{ public: boolean }>) =>
  given.some((p) => !p.public) ? { drewOnPrivate: true } : {};

/** The site's voice has no dashes between clauses; a model sometimes writes one anyway. */
export const undashed = (text: string) =>
  text.replace(/\s*[\u2014\u2013]\s*/g, ", ").replace(/[ \t]+\n/g, "\n");

/** Text as a reader sees it while it is written: citation numbers out and dashes gone. */
export const shownText = (raw: string) => undashed(raw.replace(NUMBERED, "")).trimStart();

/**
 * The part of text being written that will not change when more arrives: trailing space, an
 * unclosed bracket (a citation number coming) and a trailing dash wait for what follows them.
 */
export function settled(raw: string): string {
  let text = raw.replace(/\s+$/, "");
  const open = text.lastIndexOf("[");
  if (open > text.lastIndexOf("]")) text = text.slice(0, open).replace(/\s+$/, "");
  return text.replace(/\s*[\u2014\u2013]$/, "");
}

/** Text a round writes before this much is held, in case it is a note before a search. */
export const NOTE_CHARS = 280;
