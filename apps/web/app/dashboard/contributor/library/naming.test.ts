import assert from "node:assert/strict";
import { test } from "node:test";
import { dayFrom, linkSource, readable, titleFromFile, titleFromLink } from "./naming.ts";

test("a file's name is its title", () => {
  assert.equal(titleFromFile("Friday_Sermon__1988.mp3"), "Friday Sermon 1988");
  assert.equal(titleFromFile("Vol. 2 No. 3.pdf"), "Vol. 2 No. 3");
  assert.equal(titleFromFile(".pdf"), "Untitled");
});

test("a link is named by its own words, or by its site", () => {
  assert.equal(titleFromLink("https://a.org/files/the-first-pillar.pdf"), "The first pillar");
  assert.equal(titleFromLink("https://www.a.org/"), "a.org");
  assert.equal(titleFromLink("https://a.org/p/123"), "a.org");
  assert.equal(titleFromLink("https://youtu.be/abcdef"), "Recording at youtu.be");
  assert.equal(linkSource("https://youtu.be/abcdef").kind, "video");
  assert.equal(linkSource("https://a.org/x.pdf").kind, "pdf");
  assert.equal(linkSource("https://a.org/x").kind, "original");
});

test("a date is read as people type it, and a doubtful one is not", () => {
  for (const said of [
    "October 5, 1973",
    "Oct 5 1973",
    "5 October 1973",
    "1973-10-05",
    "Oct. 5th, 1973",
  ])
    assert.equal(dayFrom(said), "1973-10-05", said);
  assert.equal(dayFrom("October 1973"), "1973-10-01");
  assert.equal(dayFrom("1973"), "1973-01-01");
  for (const said of ["10/5/1973", "February 30, 1973", "soon", "", "Oc 1973", "1973-13-01"])
    assert.equal(dayFrom(said), null, said);
});

test("only a file with words in it is read", () => {
  assert.equal(readable({ kind: "pdf", size_bytes: 100 }), true);
  assert.equal(readable({ kind: "pdf", size_bytes: 60 * 1024 * 1024 }), false);
  assert.equal(readable({ kind: "video", size_bytes: 100 }), false);
});
