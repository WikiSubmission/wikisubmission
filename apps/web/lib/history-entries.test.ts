import assert from "node:assert/strict";
import { test } from "node:test";
import { pageBefore } from "./history-entries.ts";

const entries = (...paths: (string | null)[]) =>
  paths.map((p) => ({ url: p === null ? null : `https://example.test${p}` }));
const sameAs = (path: string) => (url: URL) => url.pathname === path;

test("the entry before is the page before", () => {
  const found = pageBefore(entries("/quran", "/quran/chapters", "/quran/2"), 2, sameAs("/quran/2"));
  assert.equal(found?.url.pathname, "/quran/chapters");
  assert.equal(found?.steps, 1);
});

test("entries of the open page in another state are stepped over", () => {
  const found = pageBefore(
    entries("/quran/chapters", "/quran/2", "/quran/2?open=verse:2:255", "/quran/2"),
    3,
    sameAs("/quran/2"),
  );
  assert.equal(found?.url.pathname, "/quran/chapters");
  assert.equal(found?.steps, 3);
});

test("nothing before the first entry", () => {
  assert.equal(pageBefore(entries("/quran/2"), 0, sameAs("/quran/2")), null);
});

test("nothing when every earlier entry is the open page", () => {
  assert.equal(pageBefore(entries("/quran/2?verse=3", "/quran/2"), 1, sameAs("/quran/2")), null);
});

test("an entry with no address ends the walk", () => {
  assert.equal(pageBefore(entries("/quran", null, "/quran/2"), 2, sameAs("/quran/2")), null);
});
