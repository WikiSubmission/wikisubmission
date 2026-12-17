import assert from "node:assert/strict";
import { test } from "node:test";
import { wayOf } from "./way.ts";

test("a later sura comes from ahead, an earlier one from behind, however it was reached", () => {
  assert.equal(
    wayOf({ kind: "chapter", chapter: 2 }, { kind: "chapter", chapter: 3 }, null),
    "ahead",
  );
  assert.equal(
    wayOf({ kind: "chapter", chapter: 3 }, { kind: "chapter", chapter: 2 }, false),
    "back",
  );
  assert.equal(
    wayOf({ kind: "chapter", chapter: 2 }, { kind: "chapter", chapter: 3 }, true),
    "ahead",
  );
});

test("the introduction stands before the first appendix", () => {
  assert.equal(wayOf({ kind: "appendix", appendix: 1 }, { kind: "introduction" }, false), "back");
  assert.equal(wayOf({ kind: "introduction" }, { kind: "appendix", appendix: 1 }, false), "ahead");
});

test("the browser's own list decides between pages of different runs", () => {
  assert.equal(wayOf({ kind: "appendices" }, { kind: "chapter", chapter: 2 }, true), "back");
  assert.equal(wayOf({ kind: "chapter", chapter: 2 }, { kind: "chapters" }, false), "ahead");
});

test("without the list, a page nearer the front page is a step back", () => {
  assert.equal(wayOf({ kind: "chapter", chapter: 2 }, { kind: "chapters" }, null), "back");
  assert.equal(wayOf({ kind: "chapters" }, { kind: "chapter", chapter: 2 }, null), "ahead");
  assert.equal(wayOf({ kind: "chapters" }, { kind: "appendices" }, null), "ahead");
  assert.equal(wayOf(null, { kind: "chapters" }, null), "ahead");
});
