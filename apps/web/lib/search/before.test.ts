import assert from "node:assert/strict";
import { test } from "node:test";
import type { SearchEntry, Visit } from "../history/index.ts";
import { latestRecents, pillTitle, type Recent } from "./before.ts";

const visit = (id: string, at: string, ref = id): Visit => ({
  id,
  kind: "chapter",
  ref,
  started_at: at,
  last_at: at,
  seconds: 60,
  progress: null,
  reached: null,
  began: null,
  listened: false,
});
const search = (id: string, at: string, query = id): SearchEntry => ({
  id,
  query,
  scope: "",
  searched_at: at,
  opened: null,
});

const id = (r: Recent) => ("visit" in r ? r.visit.id : "search" in r ? r.search.id : r.chat.id);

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
  assert.deepEqual(recents.map(id), ["s1", "v1", "v2", "s2", "s3"]);
  assert.deepEqual(latestRecents([], []), []);
});

test("each thing looked at and each search stands once, at its latest", () => {
  const recents = latestRecents(
    [
      visit("v1", "2026-11-09T10:00:00Z", "2"),
      visit("v2", "2026-11-12T10:00:00Z", "2"),
      visit("v3", "2026-11-08T10:00:00Z", "3"),
    ],
    [
      search("s1", "2026-11-10T11:00:00Z", "mercy"),
      search("s2", "2026-11-11T11:00:00Z", " Mercy "),
      search("s3", "2026-11-07T11:00:00Z", "patience"),
    ],
  );
  assert.deepEqual(recents.map(id), ["v2", "s2", "v3", "s3"]);
});

test("a chat stands among them by when it was last had", () => {
  const recents = latestRecents(
    [visit("v1", "2026-11-12T10:00:00Z")],
    [search("s1", "2026-11-10T11:00:00Z")],
    [{ id: "c1", title: "Code 19", updated: "2026-11-11T09:00:00Z" }],
  );
  assert.deepEqual(recents.map(id), ["v1", "c1", "s1"]);
});

test("a chat's pill is cut at a word near its limit", () => {
  assert.equal(pillTitle("  What is the code 19?  ", "Untitled chat"), "What is the code 19?");
  assert.equal(
    pillTitle("What does the Quran say about the messenger of the covenant", "Untitled chat"),
    "What does the Quran say about…",
  );
  assert.equal(pillTitle("", "Untitled chat"), "Untitled chat");
});
