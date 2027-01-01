import assert from "node:assert/strict";
import { test } from "node:test";
import { dayIn, gapOf, isStalled, standingOf } from "./music.ts";

test("a wait is only blamed on the service once it is long and nothing runs", () => {
  const asked = "2026-01-01T00:00:00Z";
  const job = (status: string) => ({ status, created_at: asked });
  const later = (minutes: number) => Date.parse(asked) + minutes * 60_000;
  assert.equal(isStalled([job("queued")], 0, later(1)), false);
  assert.equal(isStalled([job("queued")], 0, later(3)), true);
  assert.equal(isStalled([job("queued")], 1, later(3)), false);
  assert.equal(isStalled([job("done")], 0, later(3)), false);
});

test("a track says the first thing it still needs", () => {
  const added = { heard: true, artists: 0, rights: null, note: "" };
  assert.equal(gapOf({ ...added, heard: false }), "recording");
  assert.equal(gapOf(added), "by");
  assert.equal(gapOf({ ...added, artists: 1 }), "why");
  assert.equal(gapOf({ ...added, artists: 1, rights: "licensed" }), "note");
  assert.equal(gapOf({ ...added, artists: 1, rights: "original" }), null);
  assert.equal(standingOf({ ...added, heard: false }), "No recording yet");
  assert.equal(standingOf({ ...added, artists: 1, rights: "original" }), "Ready to make live");
});

test("a day is read as people say it", () => {
  assert.deepEqual(["2024-05-01", "May 1, 2024", "2024-02-31", "May 1", "soon"].map(dayIn), [
    "2024-05-01",
    "2024-05-01",
    null,
    null,
    null,
  ]);
});
