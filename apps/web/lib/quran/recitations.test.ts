import assert from "node:assert/strict";
import { test } from "node:test";
import { byLanguage, isVerseFile, recordedTotals, verseOfFile } from "./recitations.ts";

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

test("each language stands once, in the order it first comes, whatever the reciters' order", () => {
  const voices = [
    { id: "a1", language: "arabic" },
    { id: "e1", language: "english" },
    { id: "f1", language: "farsi" },
    { id: "a2", language: "arabic" },
    { id: "e2", language: "english" },
  ];
  assert.deepEqual(
    byLanguage(voices).map(([language, list]) => [language, list.map((v) => v.id)]),
    [
      ["arabic", ["a1", "a2"]],
      ["english", ["e1", "e2"]],
      ["farsi", ["f1"]],
    ],
  );
});

test("a verse's file is known by the ways recitations are named", () => {
  for (const name of [
    "2-255.mp3",
    "002-255.mp3",
    "002255.mp3",
    "2_255.MP3",
    "2.255.mp3",
    "2 255.mp3",
  ])
    assert.deepEqual(verseOfFile(name), { chapter: 2, verse: 255 }, name);
  assert.deepEqual(verseOfFile("002000.mp3"), { chapter: 2, verse: 0 });
  for (const name of [
    "2255.mp3",
    "2-300.mp3",
    "115-1.mp3",
    "1-0.mp3",
    "2-255.wav",
    "take 2-5.mp3",
    "2-5 (1).mp3",
  ])
    assert.equal(verseOfFile(name), null, name);
});

test("what a recitation has is its suras with any verse and its numbered verses, an opening left out", () => {
  const suras = new Map<number, readonly number[]>([
    [1, [1, 2, 3, 4, 5, 6, 7]],
    [2, [0, 1, 2]],
    [9, [5]],
  ]);
  assert.deepEqual(recordedTotals(suras), { suras: 3, verses: 10 });
  assert.deepEqual(recordedTotals(new Map()), { suras: 0, verses: 0 });
});
