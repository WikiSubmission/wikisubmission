import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  APPENDIX_COUNT,
  CHAPTER_COUNT,
  footnoteVerses,
  formatKey,
  formatRef,
  hasFootnoteMark,
  hasVerse,
  inSura,
  isRange,
  MAX_REFS,
  parseChapter,
  parseVerseKey,
  parseVerseRefs,
  plainText,
  quoteVerse,
  stripSentinels,
  VERSE_COUNTS,
} from "./keys.ts";

describe("the book's counts", () => {
  test("cover every sura", () => {
    assert.equal(VERSE_COUNTS.length, CHAPTER_COUNT);
    assert.equal(VERSE_COUNTS[1], 286);
    assert.equal(APPENDIX_COUNT, 38);
  });

  test("hasVerse knows where each sura ends", () => {
    assert.equal(hasVerse(1, 7), true);
    assert.equal(hasVerse(1, 8), false);
    assert.equal(hasVerse(9, 127), true);
    // The translation rejects the last two verses of Sura 9.
    assert.equal(hasVerse(9, 128), false);
    assert.equal(hasVerse(2, 0), false);
    assert.equal(hasVerse(115, 1), false);
  });

  test("inSura checks both ends of a range", () => {
    assert.equal(inSura({ chapter: 2, from: 280, to: 286 }), true);
    assert.equal(inSura({ chapter: 2, from: 280, to: 999 }), false);
    assert.equal(inSura({ chapter: 9, verse: 128 }), false);
  });
});

describe("parseChapter", () => {
  test("accepts every chapter from the first to the last", () => {
    assert.equal(parseChapter("1"), 1);
    assert.equal(parseChapter(String(CHAPTER_COUNT)), CHAPTER_COUNT);
    assert.equal(parseChapter(" 36 "), 36);
  });

  test("rejects zero, past the last chapter, and anything that is not plain digits", () => {
    assert.equal(parseChapter("0"), null);
    assert.equal(parseChapter("115"), null);
    assert.equal(parseChapter("1e2"), null);
    assert.equal(parseChapter("2:255"), null);
    assert.equal(parseChapter(""), null);
    assert.equal(parseChapter("abc"), null);
  });
});

describe("parseVerseKey", () => {
  test("reads a verse key with a colon or a dot", () => {
    assert.deepEqual(parseVerseKey("21:92"), { chapter: 21, verse: 92 });
    assert.deepEqual(parseVerseKey("2.255"), { chapter: 2, verse: 255 });
    assert.deepEqual(parseVerseKey(" 1 : 1 "), { chapter: 1, verse: 1 });
  });

  test("reads a space between sura and verse as the old site did", () => {
    assert.deepEqual(parseVerseKey("97 5"), { chapter: 97, verse: 5 });
    assert.deepEqual(parseVerseKey(" 2  255-260 "), { chapter: 2, from: 255, to: 260 });
    assert.equal(parseVerseKey("97 5 3"), null);
    assert.equal(parseVerseKey("975"), null);
  });

  test("reads a range only when its end is at or past its start", () => {
    assert.deepEqual(parseVerseKey("2:255-260"), { chapter: 2, from: 255, to: 260 });
    assert.deepEqual(parseVerseKey("2:255-255"), { chapter: 2, from: 255, to: 255 });
    assert.equal(parseVerseKey("2:260-255"), null);
  });

  test("rejects a chapter or verse outside the book", () => {
    assert.equal(parseVerseKey("0:1"), null);
    assert.equal(parseVerseKey("115:1"), null);
    assert.equal(parseVerseKey("2:0"), null);
    assert.equal(parseVerseKey("1e2:1"), null);
    assert.equal(parseVerseKey("2:1000"), null);
  });

  test("leaves the sura's length to inSura, so a key past its end still names the sura", () => {
    assert.deepEqual(parseVerseKey("9:128"), { chapter: 9, verse: 128 });
    assert.deepEqual(parseVerseKey("2:280-999"), { chapter: 2, from: 280, to: 999 });
  });

  test("rejects words, empty input, and a trailing dash", () => {
    assert.equal(parseVerseKey(""), null);
    assert.equal(parseVerseKey("verse"), null);
    assert.equal(parseVerseKey("2:3-"), null);
  });

  test("tells a range from a key", () => {
    const key = parseVerseKey("2:3");
    const range = parseVerseKey("2:3-4");
    assert.ok(key && !isRange(key));
    assert.ok(range && isRange(range));
  });
});

describe("parseVerseRefs", () => {
  test("reads a list of keys and ranges in the order given", () => {
    assert.deepEqual(parseVerseRefs("2:3, 8:4-5; 9:21"), [
      { chapter: 2, verse: 3 },
      { chapter: 8, from: 4, to: 5 },
      { chapter: 9, verse: 21 },
    ]);
  });

  test("reads a part written with a space as a key", () => {
    assert.deepEqual(parseVerseRefs("97:5, 25 5"), [
      { chapter: 97, verse: 5 },
      { chapter: 25, verse: 5 },
    ]);
  });

  test("is null when any part is not a reference", () => {
    assert.equal(parseVerseRefs("2:3, hello"), null);
    assert.equal(parseVerseRefs("2:3, 115:1"), null);
    assert.equal(parseVerseRefs(""), null);
    assert.equal(parseVerseRefs(", ;"), null);
  });

  test("caps the list at MAX_REFS parts", () => {
    const refs = (n: number) => Array.from({ length: n }, (_, i) => `2:${i + 1}`).join(",");
    assert.equal(parseVerseRefs(refs(MAX_REFS))?.length, MAX_REFS);
    assert.equal(parseVerseRefs(refs(MAX_REFS + 1)), null);
  });
});

describe("formatting", () => {
  test("writes a key and a range back the way the reader types them", () => {
    assert.equal(formatRef({ chapter: 2, verse: 3 }), "2:3");
    assert.equal(formatRef({ chapter: 8, from: 4, to: 5 }), "8:4-5");
    assert.equal(formatKey(21, 92), "21:92");
  });

  test("a parsed reference formats back to itself", () => {
    for (const s of ["2:3", "8:4-5", "114:6"]) {
      const k = parseVerseKey(s);
      assert.ok(k);
      assert.equal(formatRef(k), s);
    }
  });
});

describe("footnote sentinels", () => {
  test("stripSentinels removes the mark and the leading verse key", () => {
    assert.equal(stripSentinels("±1:1 The first verse."), "The first verse.");
    assert.equal(stripSentinels("±2:255-260 A range."), "A range.");
    assert.equal(stripSentinels("  plain text  "), "plain text");
  });

  test("footnoteVerses reads every verse a note's heads name in its own sura", () => {
    assert.deepEqual(footnoteVerses("±45:6 One verse.", 45), [6]);
    assert.deepEqual(
      footnoteVerses("±16:30-32 The righteous taste only the first death.", 16),
      [30, 31, 32],
    );
    assert.deepEqual(footnoteVerses("±11:40 & 44 This is God's proven truth.", 11), [40, 44]);
    assert.deepEqual(footnoteVerses("±15:1 & ±15:9 The divine source.", 15), [1, 9]);
  });

  test("footnoteVerses reads a second note's head and only heads", () => {
    const text =
      "±6:113 The Quran provides criteria (see 17:45-46).\n\n±6:113-115 Upholding any source.";
    assert.deepEqual(footnoteVerses(text, 6), [113, 114, 115]);
    assert.deepEqual(footnoteVerses("±±2:3 When God uses the plural.", 2), [3]);
    // A key in the body and a mark in the middle of a line are not heads.
    assert.deepEqual(
      footnoteVerses("±2:238 Found in 2:238, 11:114; use (±) for Sura 1.", 2),
      [238],
    );
  });

  test("footnoteVerses keeps to the sura and to verses that exist", () => {
    assert.deepEqual(footnoteVerses("±9:1 & ±9:127 This is the only sura.", 9), [1, 127]);
    assert.deepEqual(footnoteVerses("±1:1-9 Past the end.", 1), [1, 2, 3, 4, 5, 6, 7]);
    assert.deepEqual(footnoteVerses("±2:3 Another sura.", 3), []);
    assert.deepEqual(footnoteVerses("No head at all.", 2), []);
  });

  test("plainText removes only the mark", () => {
    assert.equal(plainText("In the name± of God"), "In the name of God");
    assert.equal(hasFootnoteMark("a±b"), true);
    assert.equal(hasFootnoteMark("ab"), false);
  });
});

test("a verse is quoted with its key in brackets before its words", () => {
  assert.equal(
    quoteVerse("2:5", "These are guided by their Lord; these are the winners."),
    "[2:5] These are guided by their Lord; these are the winners.",
  );
});
