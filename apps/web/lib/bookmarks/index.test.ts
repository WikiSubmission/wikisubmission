import assert from "node:assert/strict";
import { test } from "node:test";
import { bookmarkTags, isBookmarkRef, parseBookmarks, tidyTags } from "./index.ts";

test("a reference holds to the table's rule for its kind", () => {
  for (const ref of ["2:255", "114:6", "1:1"]) assert.equal(isBookmarkRef("verse", ref), true, ref);
  for (const ref of ["2", "115:1", "2:0", "02:255", "2:255:1", "2:255a", ""])
    assert.equal(isBookmarkRef("verse", ref), false, ref);
  assert.equal(isBookmarkRef("chapter", "36"), true);
  for (const ref of ["0", "115", "two"]) assert.equal(isBookmarkRef("chapter", ref), false, ref);
  assert.equal(isBookmarkRef("appendix", "19"), true);
  assert.equal(isBookmarkRef("appendix", "0"), false);
  assert.equal(isBookmarkRef("work", "quran-the-final-testament"), true);
  for (const ref of ["Not A Slug", "", "-a", "a--b"])
    assert.equal(isBookmarkRef("work", ref), false, ref);
});

test("a guest's bookmarks read back newest first, without what the table would refuse", () => {
  const raw = JSON.stringify([
    { kind: "verse", ref: "2:255", note: "", created_at: "2026-10-01T00:00:00Z" },
    { kind: "chapter", ref: "36", created_at: "2026-10-03T00:00:00Z" },
    { kind: "verse", ref: "2:255", note: "again", created_at: "2026-10-04T00:00:00Z" },
    { kind: "track", ref: "x", note: "", created_at: "2026-10-02T00:00:00Z" },
    { kind: "work", ref: "Bad Slug", note: "", created_at: "2026-10-02T00:00:00Z" },
    { kind: "appendix", ref: "1", note: "", created_at: "not a date" },
    null,
  ]);
  assert.deepEqual(parseBookmarks(raw), [
    { kind: "chapter", ref: "36", note: "", tags: [], created_at: "2026-10-03T00:00:00Z" },
    { kind: "verse", ref: "2:255", note: "", tags: [], created_at: "2026-10-01T00:00:00Z" },
  ]);
});

test("nothing kept, or something unreadable, is no bookmarks", () => {
  assert.deepEqual(parseBookmarks(null), []);
  assert.deepEqual(parseBookmarks("{"), []);
  assert.deepEqual(parseBookmarks('{"kind":"verse"}'), []);
});

test("tags are tidied as the table tidies them, and cut to what it holds", () => {
  assert.deepEqual(tidyTags(["  Night   prayer ", "night PRAYER", "", 7, "Mercy"]), [
    "Night prayer",
    "Mercy",
  ]);
  assert.deepEqual(tidyTags([`${"x".repeat(39)} y`]), ["x".repeat(39)]);
  assert.equal(tidyTags(Array.from({ length: 12 }, (_, i) => `t${i}`)).length, 10);
});

test("a guest's tags read back tidied, and the tags in use are counted A to Z", () => {
  const raw = JSON.stringify([
    {
      kind: "verse",
      ref: "1:1",
      tags: ["mercy", " Mercy ", "Dawn"],
      created_at: "2026-10-01T00:00:00Z",
    },
    { kind: "verse", ref: "2:255", tags: "Dawn", created_at: "2026-10-02T00:00:00Z" },
  ]);
  const list = parseBookmarks(raw);
  assert.deepEqual(
    list.map((b) => b.tags),
    [[], ["mercy", "Dawn"]],
  );
  const dawn = { kind: "verse" as const, ref: "1:2", note: "", tags: ["Dawn"], created_at: "" };
  assert.deepEqual(bookmarkTags([...list, dawn]), [
    { tag: "Dawn", count: 2 },
    { tag: "mercy", count: 1 },
  ]);
});
