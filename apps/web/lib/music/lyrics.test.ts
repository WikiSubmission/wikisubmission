import assert from "node:assert/strict";
import { test } from "node:test";
import { lyricsParts } from "./lyrics.ts";

test("a line in brackets names the part beneath it", () => {
  assert.deepEqual(lyricsParts("[Verse 1]\nOne\r\nTwo\n\n [ Chorus ] \r\nThree\n\nFour\n"), [
    { name: "Verse 1", words: "One\nTwo" },
    { name: "Chorus", words: "Three\n\nFour" },
  ]);
});

test("words before the first name stand without one, and a part may have no words", () => {
  assert.deepEqual(lyricsParts("One\n[Instrumental]\n\n[Outro]\nTwo"), [
    { name: null, words: "One" },
    { name: "Instrumental", words: "" },
    { name: "Outro", words: "Two" },
  ]);
});

test("brackets within a sung line, empty ones and parentheses are left as written", () => {
  const words = "One [softly] two\n[]\n(Three)\n[a] and [b]";
  assert.deepEqual(lyricsParts(words), [{ name: null, words }]);
  assert.deepEqual(lyricsParts(" \n"), []);
});
