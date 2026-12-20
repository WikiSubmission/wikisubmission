import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  chosenFootnote,
  chosenPassage,
  chosenSubtitle,
  plainWords,
  readingShown,
  selectionQuestion,
  selectionRefs,
  selectionText,
  verseCopy,
} from "./selection.ts";

const VERSE = {
  key: "2:5",
  plain: "These are guided by their Lord.",
  arabic: "أُو۟لَـٰٓئِكَ",
  transliterated: "Ula-ika AAala hudan",
  subtitle: "The Believers",
  footnotes: ["A note on the guided."],
  alternates: [{ translation: "turkish" as const, text: "Bunlar Rablerinden." }],
};
const ALL = {
  arabic: true,
  also: ["turkish" as const],
  translit: true,
  subtitles: true,
  notes: true,
};

describe("selection", () => {
  test("joins the verses in the book's order, each as a single verse is copied", () => {
    const text = selectionText([
      { key: "3:7", text: "[3:7] Third." },
      { key: "2:256", text: "[2:256] Second." },
      { key: "2:10", text: "[2:10] First." },
    ]);
    assert.equal(text, "[2:10] First.\n\n[2:256] Second.\n\n[3:7] Third.");
  });

  test("a verse is copied with its parts in the book's order, a blank line between", () => {
    assert.equal(
      verseCopy(VERSE, ALL),
      [
        "The Believers",
        "[2:5] These are guided by their Lord.",
        "Bunlar Rablerinden.",
        "أُو۟لَـٰٓئِكَ",
        "Ula-ika AAala hudan",
        "*2:5 A note on the guided.",
      ].join("\n\n"),
    );
  });

  test("a footnote holding a second note marks each", () => {
    assert.equal(
      verseCopy(
        { ...VERSE, footnotes: ["First note.\n\n2:5 Second note."] },
        { ...ALL, arabic: false, also: [], translit: false, subtitles: false },
      ),
      ["[2:5] These are guided by their Lord.", "*2:5 First note.\n\n*2:5 Second note."].join(
        "\n\n",
      ),
    );
  });

  test("a copy leaves out what the reader has off", () => {
    assert.equal(
      verseCopy(VERSE, {
        ...ALL,
        arabic: false,
        also: [],
        translit: false,
        subtitles: false,
        notes: false,
      }),
      "[2:5] These are guided by their Lord.",
    );
    // Reading with nothing beside it: the primary, its subtitle and notes where they are on.
    assert.equal(
      verseCopy(VERSE, readingShown({ subtitles: true, notes: false, pairs: [], original: false })),
      "The Believers\n\n[2:5] These are guided by their Lord.",
    );
    // The texts set beside the book come with the verse; the original read alone brings none.
    assert.equal(
      verseCopy(
        VERSE,
        readingShown({ subtitles: false, notes: false, pairs: ["arabic"], original: false }),
      ),
      `[2:5] These are guided by their Lord.\n\n${VERSE.arabic}`,
    );
    assert.equal(
      verseCopy(
        VERSE,
        readingShown({ subtitles: false, notes: false, pairs: ["arabic"], original: true }),
      ),
      "[2:5] These are guided by their Lord.",
    );
  });

  test("runs of neighbors in one sura read as ranges", () => {
    assert.deepEqual(selectionRefs(["2:257", "3:7", "2:255", "2:256", "3:9"]), [
      "2:255-257",
      "3:7",
      "3:9",
    ]);
  });

  test("asks about one verse as its card does, and names several", () => {
    const keys = (...k: string[]) => k.map((key) => ({ key, text: "" }));
    assert.equal(selectionQuestion(keys("2:255")), "Explain verse 2:255.");
    assert.equal(selectionQuestion(keys("2:255", "2:256")), "Explain verses 2:255-256.");
    assert.equal(selectionQuestion(keys("2:255", "3:7")), "Explain verses 2:255 and 3:7.");
    assert.equal(
      selectionQuestion(keys("3:9", "2:255", "3:7", "2:256")),
      "Explain verses 2:255-256, 3:7, and 3:9.",
    );
  });

  test("sets a verse's subtitle before it and its footnote after, other passages last", () => {
    const text = selectionText([
      chosenPassage("a1", "Appendix 1, One of the Great Miracles", "The Quran is characterized."),
      chosenFootnote("2:255", "A note."),
      { key: "2:255", text: "[2:255] The verse." },
      chosenSubtitle("2:255", "The Footstool"),
      { key: "1:1", text: "[1:1] First." },
    ]);
    assert.equal(
      text,
      [
        "[1:1] First.",
        "The Footstool",
        "[2:255] The verse.",
        "*2:255 A note.",
        "Appendix 1, One of the Great Miracles\n\nThe Quran is characterized.",
      ].join("\n\n"),
    );
  });

  test("names every kind chosen in a question, the book's own first", () => {
    assert.equal(
      selectionQuestion([
        chosenPassage("a1", "Appendix 1", "Words."),
        { key: "2:255", text: "" },
        chosenFootnote("2:255", "A note."),
      ]),
      "Explain verse 2:255, the footnote to 2:255, and Appendix 1.",
    );
  });

  test("leaves out footnote and search marks", () => {
    assert.equal(plainWords("Most Merciful.± ⟦mercy⟧ here "), "Most Merciful. mercy here");
  });
});
