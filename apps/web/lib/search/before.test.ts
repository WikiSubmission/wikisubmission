import assert from "node:assert/strict";
import { test } from "node:test";
import type { SearchEntry, Visit } from "../history/index.ts";
import { latestRecents, pillTitle } from "./before.ts";

const visit = (id: string, at: string): Visit => ({
  id,
  kind: "chapter",
  ref: "2",
  started_at: at,
  last_at: at,
  seconds: 60,
  progress: null,
  reached: null,
  began: null,
  listened: false,
});
const search = (id: string, at: string): SearchEntry => ({
  id,
  query: "mercy",
  scope: "",
  searched_at: at,
  opened: null,
});

test("visits and searches together, newest first, five at most", () => {
  const recents = latestRecents(
    [visit("v1", "2026-11-12T10:00:00Z"), visit("v2", "2026-11-11T10:00:00Z")],
    [
      search("s1", "2026-11-12T11:00:00Z"),
      search("s2", "2026-11-10T11:00:00Z"),
      search("s3", "2026-11-09T11:00:00Z"),
      search("s4", "2026-11-08T11:00:00Z"),
    ],
  );
  assert.deepEqual(
    recents.map((r) => ("visit" in r ? r.visit.id : r.search.id)),
    ["s1", "v1", "v2", "s2", "s3"],
  );
  assert.deepEqual(latestRecents([], []), []);
});

test("a chat's pill is cut at a word near its limit", () => {
  assert.equal(pillTitle("  What is the code 19?  ", "Untitled chat"), "What is the code 19?");
  assert.equal(
    pillTitle("What does the Quran say about the messenger of the covenant", "Untitled chat"),
    "What does the Quran say about…",
  );
  assert.equal(pillTitle("", "Untitled chat"), "Untitled chat");
});
