import assert from "node:assert/strict";
import { test } from "node:test";
import { answersOf, moved, movesFrom, namesOf, placeOf } from "./words.ts";

test("choices are pictures only where every one has one", () => {
  assert.equal(answersOf({}), null);
  assert.equal(answersOf({ choices: [{ picture: "a" }, { picture: "b" }] })?.pictures, true);
  assert.equal(answersOf({ choices: [{ picture: "a" }, {}] })?.pictures, false);
  assert.equal(answersOf({ choices: [] })?.pictures, false);
});

test("names read as a sentence, without the comma before and", () => {
  assert.equal(namesOf(["Yusuf"]), "Yusuf");
  assert.equal(namesOf(["Yusuf", "Sami"]), "Yusuf and Sami");
  assert.equal(namesOf(["Yusuf", "Sami", "Zain"]), "Yusuf, Sami and Zain");
});

test("a place is said in words to ten, then as a figure", () => {
  assert.equal(placeOf(0), "first");
  assert.equal(placeOf(9), "tenth");
  assert.deepEqual([10, 11, 12, 20, 21, 22].map(placeOf), [
    "11th",
    "12th",
    "13th",
    "21st",
    "22nd",
    "23rd",
  ]);
});

test("a place offers only the moves that change it, none said twice", () => {
  const labels = (i: number, n: number) => movesFrom(i, n).map((m) => m.label);
  assert.deepEqual(labels(0, 1), []);
  assert.deepEqual(labels(0, 2), ["Last"]);
  assert.deepEqual(labels(1, 2), ["First"]);
  assert.deepEqual(labels(2, 5), ["First", "Earlier", "Later", "Last"]);
  assert.deepEqual(labels(1, 5), ["First", "Later", "Last"]);
  assert.deepEqual(moved(["a", "b", "c"], 0, 2), ["b", "c", "a"]);
  assert.deepEqual(moved(["a", "b", "c"], 2, 0), ["c", "a", "b"]);
});
