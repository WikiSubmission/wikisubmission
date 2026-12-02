import assert from "node:assert/strict";
import { test } from "node:test";
import { isVerseFile } from "./recitations.ts";

test("a verse's file is named as a player asks for it, for a verse the sura has", () => {
  assert.equal(isVerseFile("2-255.mp3"), true);
  assert.equal(isVerseFile("2-0.mp3"), true);
  assert.equal(isVerseFile("114-6.mp3"), true);
  assert.equal(isVerseFile("002-005.mp3"), false);
  assert.equal(isVerseFile("2-05.mp3"), false);
  assert.equal(isVerseFile("2-300.mp3"), false);
  assert.equal(isVerseFile("115-1.mp3"), false);
  assert.equal(isVerseFile("1-0.mp3"), false);
  assert.equal(isVerseFile("9-0.mp3"), false);
  assert.equal(isVerseFile("2-255.ogg"), false);
});
