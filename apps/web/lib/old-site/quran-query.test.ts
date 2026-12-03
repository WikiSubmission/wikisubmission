import assert from "node:assert/strict";
import { test } from "node:test";
import { oldQuranAddress, oldTopicSlug, oldVerseAddress } from "./quran-query.ts";

test("the old index's topic query and a bare slug name a topic; words do not", () => {
  assert.equal(oldTopicSlug("topics%20people-of-the-scripture"), "people-of-the-scripture");
  assert.equal(oldTopicSlug("Topic%20Prayer"), "prayer");
  assert.equal(oldTopicSlug("people-of-the-scripture"), "people-of-the-scripture");
  assert.equal(oldTopicSlug("god"), null);
  assert.equal(oldTopicSlug("god%20alone"), null);
  assert.equal(oldTopicSlug("2:255-257"), null);
  assert.equal(oldTopicSlug("%E0%A4%A"), null);
});

test("the old reader's verse in the path lands on the verse, with a colon or a space", () => {
  assert.equal(oldQuranAddress("2:255"), "/quran/2?verse=255");
  assert.equal(oldQuranAddress("2%3A255"), "/quran/2?verse=255");
  assert.equal(oldQuranAddress("2%20255"), "/quran/2?verse=255");
  assert.equal(oldQuranAddress("9:130"), "/quran/9");
});

test("a range, a list or words become a search, and a number that is no sura stays a 404", () => {
  assert.equal(oldQuranAddress("2:255-257"), "/quran/search?q=2%3A255-257");
  assert.equal(oldQuranAddress("1:4,2:45"), "/quran/search?q=1%3A4%2C2%3A45");
  assert.equal(oldQuranAddress("god%20alone"), "/quran/search?q=god+alone");
  assert.equal(oldQuranAddress("115"), null);
  assert.equal(oldQuranAddress("games"), null);
  assert.equal(oldQuranAddress("%E0%A4%A"), null);
});

test("the old reader's verse as two segments lands on the verse, or the sura when it has none", () => {
  assert.equal(oldVerseAddress("2", "255"), "/quran/2?verse=255");
  assert.equal(oldVerseAddress("2", "300"), "/quran/2");
  assert.equal(oldVerseAddress("2", "0"), "/quran/2");
  assert.equal(oldVerseAddress("115", "3"), "/quran/115");
  assert.equal(oldVerseAddress("2", "abc"), null);
  assert.equal(oldVerseAddress("god", "1"), null);
});
