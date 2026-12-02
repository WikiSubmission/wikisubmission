import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  cleanGloss,
  rootFromSlug,
  rootSlug,
  senses,
  toRoot,
  toRootVerses,
  toVerseWords,
} from "./words.ts";

describe("cleanGloss", () => {
  test("drops the sentence's punctuation and keeps the implied words", () => {
    assert.equal(cleanGloss("(of) God,"), "(of) God");
    assert.equal(cleanGloss("Most Merciful."), "Most Merciful");
    assert.equal(cleanGloss(" A.L.M. "), "A.L.M");
    assert.equal(cleanGloss("Lord (of)"), "Lord (of)");
    assert.equal(cleanGloss("God -"), "God");
  });
});

describe("senses", () => {
  test("splits the lexicon on semicolons, each sense once, in order", () => {
    assert.deepEqual(senses("to know; distinguish;  nation; Distinguish; "), [
      "to know",
      "distinguish",
      "nation",
    ]);
    assert.deepEqual(senses(null), []);
    assert.deepEqual(senses(""), []);
  });
});

describe("toVerseWords", () => {
  test("zips the parallel arrays into words, a missing root as null", () => {
    const [verse] = toVerseWords([
      {
        verse_number: 1,
        arabic: ["الٓمٓ", "ذَٰلِكَ"],
        transliterated: ["alif-lam-meem", "dhalika"],
        glosses: ["A.L.M.", "This"],
        roots: ["", "ذ ل ك"],
        root_gists: ["", "that"],
        root_words: [0, 15],
      },
    ]);
    assert.equal(verse?.verse, 1);
    assert.deepEqual(verse?.words[0], {
      position: 1,
      arabic: "الٓمٓ",
      transliterated: "alif-lam-meem",
      gloss: "A.L.M",
      root: null,
      gist: null,
      rootWords: 0,
    });
    assert.equal(verse?.words[1]?.root, "ذ ل ك");
    assert.equal(verse?.words[1]?.rootWords, 15);
  });
});

describe("toRoot", () => {
  test("sums the forms and reads the senses once", () => {
    const root = toRoot("ر ح م", [
      {
        form: "رحيم",
        spelling: "رَّحِيمٌ",
        gloss: "Merciful.",
        words: 60,
        verses: 60,
        meanings: "to love; have mercy",
      },
      {
        form: "رحمة",
        spelling: "رَحْمَةً",
        gloss: "mercy",
        words: 34,
        verses: 33,
        meanings: "to love; have mercy",
      },
    ]);
    assert.equal(root?.words, 94);
    assert.deepEqual(root?.senses, ["to love", "have mercy"]);
    assert.equal(root?.forms[0]?.gloss, "Merciful");
  });

  test("is null for a root no word has", () => {
    assert.equal(toRoot("x", []), null);
  });
});

describe("toRootVerses", () => {
  test("keys each verse and pairs its words", () => {
    const { items, total } = toRootVerses([
      {
        chapter_number: 1,
        verse_number: 1,
        word_indexes: [3, 4],
        arabic: ["ٱلرَّحْمَـٰنِ", "ٱلرَّحِيمِ"],
        glosses: ["Most Gracious,", "Most Merciful."],
        body: "In the name of GOD, Most Gracious, Most Merciful.±",
        total: 312,
        verse_arabic: ["بِسْمِ", "ٱللَّهِ"],
        verse_transliterated: ["bis'mi", "l-lahi"],
        verse_glosses: ["In (the) name", "(of) God,"],
        verse_roots: ["س م و", ""],
        verse_gists: ["to be high", ""],
      },
    ]);
    assert.equal(total, 312);
    assert.deepEqual(items[0]?.all[1], {
      arabic: "ٱللَّهِ",
      transliterated: "l-lahi",
      gloss: "(of) God",
      root: null,
      gist: null,
    });
    assert.equal(items[0]?.key, "1:1");
    assert.deepEqual(items[0]?.words[1], { position: 4, arabic: "ٱلرَّحِيمِ", gloss: "Most Merciful" });
    assert.equal(items[0]?.chapter, 1);
  });

  test("counts nothing when nothing matches", () => {
    assert.deepEqual(toRootVerses([]), { items: [], total: 0 });
  });
});

describe("rootSlug and rootFromSlug", () => {
  test("spell a root as letters and read it back", () => {
    assert.equal(rootSlug("ر ح م"), "rHm");
    assert.equal(rootSlug("ا ل ه"), "Alh");
    assert.equal(rootSlug("ش ذ ذ"), "cVV");
    assert.equal(rootFromSlug("rHm"), "ر ح م");
    for (const root of ["ر ب ب", "ع ل م", "ا ل ل ی", "آ د م", "ظ ل م"])
      assert.equal(rootFromSlug(rootSlug(root)), root);
  });

  test("keep a root with a letter outside the table in Arabic", () => {
    assert.equal(rootSlug("س و \uFFFD"), "س و \uFFFD");
    assert.equal(rootFromSlug("س و \uFFFD"), "س و \uFFFD");
  });

  test("refuse what is not a root", () => {
    assert.equal(rootFromSlug(""), null);
    assert.equal(rootFromSlug("rH1"), null);
    assert.equal(rootFromSlug("P"), null);
    assert.equal(rootFromSlug("<script>"), null);
  });
});
