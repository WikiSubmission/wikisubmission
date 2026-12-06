import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { AiSource } from "@ws/db/contract";
import { aboutVerseQuestion, followUps, namesVerse } from "./chat-follow-ups.ts";

const verse = (chapter: number, n: number, note?: true): AiSource => ({
  kind: "verse",
  label: `${chapter}:${n}`,
  chapter,
  verse: n,
  ...(note ? { note } : {}),
});
const appendix = (number: number): AiSource => ({
  kind: "appendix",
  label: `Appendix ${number}`,
  number,
});

describe("follow-up questions", () => {
  test("the verses an answer cites lead, two at most, each once", () => {
    assert.deepEqual(followUps([verse(2, 255), verse(3, 7), verse(2, 255), verse(4, 1)]), [
      "Explain verse 2:255.",
      "Explain verse 3:7.",
      "Tell me more.",
    ]);
  });

  test("a verse's footnote is not a verse it cites", () => {
    assert.deepEqual(followUps([verse(2, 255, true)]), [
      "Tell me more.",
      "Explain it more simply.",
      "Which verses support this?",
    ]);
  });

  test("the verse the chat is about is left out, but still counts as cited", () => {
    assert.deepEqual(followUps([verse(79, 18), appendix(19)], "79:18"), [
      "What does Appendix 19 say?",
      "Tell me more.",
      "Explain it more simply.",
    ]);
  });

  test("one appendix follows the verses", () => {
    assert.deepEqual(followUps([appendix(1), verse(36, 1), appendix(2)]), [
      "Explain verse 36:1.",
      "What does Appendix 1 say?",
      "Tell me more.",
    ]);
  });

  test("an answer with no sources offers the standing three", () => {
    assert.deepEqual(followUps(undefined), [
      "Tell me more.",
      "Explain it more simply.",
      "Which verses support this?",
    ]);
  });
});

describe("a verse chat's first question", () => {
  test("names the verse where the question does not", () => {
    assert.equal(
      aboutVerseQuestion("79:18", "What does this mean?"),
      "About verse 79:18: What does this mean?",
    );
    assert.equal(aboutVerseQuestion("79:18", "Explain verse 79:18."), "Explain verse 79:18.");
  });

  test("a longer number is not the key", () => {
    assert.equal(namesVerse("Is 79:18 literal?", "79:18"), true);
    assert.equal(namesVerse("See 79:180", "79:18"), false);
    assert.equal(namesVerse("See 179:18", "79:18"), false);
    assert.equal(namesVerse("79:18-20", "79:18"), true);
  });
});
