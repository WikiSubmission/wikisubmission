import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { aboutVerseQuestion, namesVerse } from "./verse-question.ts";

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
