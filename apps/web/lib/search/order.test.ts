import assert from "node:assert/strict";
import { test } from "node:test";
import { scopeOrder } from "./order.ts";

const hit = (id: string, source: string, section: string | null, score: number) => ({
  id,
  source,
  section,
  score,
});

test("no appendix stands ahead of the first verse in a scope", () => {
  const order = scopeOrder([
    hit("appendix-37", "appendices", "scripture", 0.8),
    hit("12:74", "quran", "scripture", 0.5),
    hit("5:38", "quran", "scripture", 0.45),
  ]).map((h) => h.id);
  assert.deepEqual(order, ["12:74", "appendix-37", "5:38"]);
});

test("a verse leads where it comes within the share of the closest", () => {
  const order = scopeOrder([
    hit("issue", "newsletters", "archives", 0.72),
    hit("74:30", "quran", "scripture", 0.59),
  ]).map((h) => h.id);
  assert.deepEqual(order, ["74:30", "issue"]);
});

test("a scope with no verse keeps the order of its scores", () => {
  const order = scopeOrder([hit("b", "books", "books", 0.4), hit("a", "books", "books", 0.6)]).map(
    (h) => h.id,
  );
  assert.deepEqual(order, ["a", "b"]);
});
