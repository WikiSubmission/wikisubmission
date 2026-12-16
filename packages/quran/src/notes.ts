import { APPENDIX_COUNT, hasVerse } from "./keys.ts";

/**
 * References in a footnote's text: the appendices, the introduction, and other verses, found
 * where Dr. Khalifa's notes name them ("see Appendices 1, 2, & 26", "App. 1", "Appendix One",
 * "see the INTRODUCTION", "(see 22:78 and Appendix 9)", "6:121, 148, 150; 7:32", "Footnote 5:38",
 * "Verse 146", "verses 27, 28, 29, and 30"), so a reader can open each in its own sheet. A Bible
 * citation ("Malachi 3:1", "Isaiah 65:17 & 66:22") is left as text.
 */

export type NoteSegment =
  | { kind: "text"; text: string }
  /** A verse, or the first verse of a range, with the text as the note wrote it ("3:54-55"). */
  | { kind: "verse"; chapter: number; verse: number; text: string }
  | { kind: "appendix"; number: number; text: string }
  | { kind: "introduction"; text: string };

const BIBLE =
  /\b(?:Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|Samuel|Kings|Chronicles|Ezra|Nehemiah|Esther|Job|Psalms?|Proverbs|Ecclesiastes|Songs?|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|Corinthians|Galatians|Ephesians|Philippians|Colossians|Thessalonians|Timothy|Titus|Philemon|Hebrews|James|Peter|Jude|Revelation)\s*$/;

/** A number, or a range of two ("12- 14" as the notes sometimes space it). */
const NUM = String.raw`\d{1,3}(?:\s*-\s*\d{1,3})?`;
/** What joins the items of a list: a comma, an ampersand, "and", or a semicolon, with spaces. */
const JOIN = String.raw`\s*(?:,\s*(?:and|&)?|&|;|\band)\s*`;

const SCAN = new RegExp(
  [
    // The introduction, named as a word.
    String.raw`(?<intro>\bINTRODUCTION\b|\bIntroduction\b)`,
    // An appendix or several: "Appendix 7", "App. 1", "Appendix One", "Appendices 1, 2, & 26".
    String.raw`(?<appendix>\bApp(?:endix|endices|\.)\s+(?:\d{1,2}|One)(?:${JOIN}\d{1,2})*)`,
    // Verse keys, continued by more keys or by verses of the same sura: "6:121, 148; 7:32".
    String.raw`(?<keys>(?<![\d:])\d{1,3}\s*:\s*${NUM}(?:${JOIN}(?:\d{1,3}\s*:\s*)?${NUM})*(?!\d|:\d))`,
    // Verses of the sura the note is in: "Verse 146", "verses 27, 28, 29, and 30".
    String.raw`(?<bare>\b[Vv]erses?\s+\d{1,3}(?:${JOIN}\d{1,3})*(?!\s*:\s*\d))`,
  ].join("|"),
  "g",
);

/** The items of a list, each with where it sits in the text. */
function items(text: string, at: number): Array<{ text: string; at: number }> {
  const out: Array<{ text: string; at: number }> = [];
  const re = /(?:\d{1,3}\s*:\s*)?\d{1,3}(?:\s*-\s*\d{1,3})?|One/g;
  for (const m of text.matchAll(re)) out.push({ text: m[0], at: at + m.index });
  return out;
}

/** The note's text cut into plain runs and the references in them, in order. */
export function noteReferences(text: string, chapter: number): NoteSegment[] {
  const out: NoteSegment[] = [];
  let from = 0;
  const plain = (to: number) => {
    if (to > from) out.push({ kind: "text", text: text.slice(from, to) });
    from = to;
  };
  const link = (seg: Exclude<NoteSegment, { kind: "text" }>, at: number) => {
    plain(at);
    out.push(seg);
    from = at + seg.text.length;
  };
  for (const m of text.matchAll(SCAN)) {
    const g = m.groups ?? {};
    if (g.intro) {
      link({ kind: "introduction", text: m[0] }, m.index);
    } else if (g.appendix) {
      const head = /^App(?:endix|endices|\.)\s+/.exec(m[0])?.[0] ?? "";
      for (const item of items(m[0].slice(head.length), m.index + head.length)) {
        const n = item.text === "One" ? 1 : Number(item.text);
        if (n >= 1 && n <= APPENDIX_COUNT)
          link({ kind: "appendix", number: n, text: item.text }, item.at);
      }
    } else if (g.keys) {
      // A book of the Bible before the first key makes the whole list its citation.
      if (BIBLE.test(text.slice(Math.max(0, m.index - 24), m.index))) continue;
      let current = 0;
      for (const item of items(m[0], m.index)) {
        const parts = item.text.split(":");
        const verses = (parts.length > 1 ? parts[1] : parts[0]) ?? "";
        if (parts.length > 1) current = Number(parts[0]);
        const [first, last] = verses.split("-").map((s) => Number(s.trim()));
        if (first === undefined || !hasVerse(current, first)) continue;
        if (last !== undefined && (last < first || !hasVerse(current, last))) continue;
        link({ kind: "verse", chapter: current, verse: first, text: item.text }, item.at);
      }
    } else if (g.bare) {
      const head = /^[Vv]erses?\s+/.exec(m[0])?.[0] ?? "";
      for (const item of items(m[0].slice(head.length), m.index + head.length)) {
        const n = Number(item.text);
        if (hasVerse(chapter, n))
          link({ kind: "verse", chapter, verse: n, text: item.text }, item.at);
      }
    }
  }
  plain(text.length);
  return out;
}
