import assert from "node:assert/strict";
import { test } from "node:test";
import { namedIn, placesNamed } from "./places.ts";

test("a place is reached by the start of any of its words", () => {
  assert.deepEqual(placesNamed("book"), ["bookmarks", "library"]);
  assert.deepEqual(placesNamed("Prayer"), ["practices"]);
  assert.deepEqual(placesNamed("ramadan"), ["practices"]);
  assert.deepEqual(placesNamed("appendix"), ["appendices"]);
  assert.deepEqual(placesNamed("mosq"), ["communities"]);
});

test("a short or unknown query reaches no place", () => {
  assert.deepEqual(placesNamed("bo"), []);
  assert.deepEqual(placesNamed("mercy"), []);
  assert.deepEqual(placesNamed("   "), []);
});

test("names are found inside, accents and case aside, two at most", () => {
  const artists = [{ name: "Ṣūfī Voices" }, { name: "Sufiyan" }, { name: "Sufi Choir" }];
  assert.deepEqual(
    namedIn("sufi", artists, (a) => a.name).map((a) => a.name),
    ["Ṣūfī Voices", "Sufiyan"],
  );
  assert.deepEqual(
    namedIn("su", artists, (a) => a.name),
    [],
  );
});
