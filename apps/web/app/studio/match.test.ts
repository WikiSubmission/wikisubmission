import assert from "node:assert/strict";
import { test } from "node:test";
import { matchStudio, type StudioEntry } from "./match.ts";

const entry = (id: string, title: string, words: string, medium = "photo"): StudioEntry => ({
  id,
  href: `/studio/file/${id}`,
  album: null,
  title,
  medium,
  shelf: medium,
  archival: false,
  type: "Landscape",
  words,
});
const list = [
  entry("a", "Olive and fig", "Trees Calm"),
  entry("b", "Steady rain", "Rain Water", "sound"),
  entry("c", "Rain on the hills", "Café"),
];

test("a file is found by its tags, and one named by the words comes first", () => {
  assert.deepEqual(
    matchStudio(list, "trees").map((s) => s.id),
    ["a"],
  );
  assert.deepEqual(
    matchStudio([entry("d", "Hills", "Rain"), ...list], "rain").map((s) => s.id),
    ["b", "c", "d"],
  );
});

test("a recitation is found, and never its suras", () => {
  const sura = { ...entry("s", "Chapter 1, The Key (Persian)", "", "sound"), within: true };
  const whole = entry("w", "The Quran in Persian, recited by Tina", "", "album");
  assert.deepEqual(
    matchStudio([sura, whole], "persian").map((s) => s.id),
    ["w"],
  );
});

test("every word has to match, accents aside, and no words offer the newest", () => {
  assert.deepEqual(
    matchStudio(list, "rain cafe").map((s) => s.id),
    ["c"],
  );
  assert.equal(matchStudio(list, "").length, 3);
  assert.equal(matchStudio(list, "nothing").length, 0);
});
