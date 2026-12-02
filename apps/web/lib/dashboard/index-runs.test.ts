import assert from "node:assert/strict";
import { test } from "node:test";
import { INDEX_STALE_MS, quiet, stopped } from "./index-runs.ts";

test("a run that met failing documents finished; one that threw or missed a source stopped", () => {
  assert.equal(stopped({ ok: true, detail: [], documents_failed: 0 }), false);
  // Only a corrupt upload failed: the run indexed everything else.
  assert.equal(stopped({ ok: false, detail: ["added/a.pdf: bad"], documents_failed: 1 }), false);
  // Thrown or interrupted: no lines, nothing reached.
  assert.equal(stopped({ ok: false, detail: [], documents_failed: 0 }), true);
  assert.equal(stopped({ ok: false, detail: null, documents_failed: 0 }), true);
  // A source not reached besides a document.
  const both = ["added/a.pdf: bad", "blog: not reached, deadline"];
  assert.equal(stopped({ ok: false, detail: both, documents_failed: 1 }), true);
  // A row written before the count existed reads as stopped, as every failed run did.
  assert.equal(stopped({ ok: false, detail: ["added/a.pdf: bad"], documents_failed: 0 }), true);
});

test("the indexer is quiet after two missed hourly runs", () => {
  const now = Date.parse("2026-10-06T12:00:00Z");
  assert.equal(quiet(new Date(now - INDEX_STALE_MS + 60_000).toISOString(), now), false);
  assert.equal(quiet(new Date(now - INDEX_STALE_MS - 60_000).toISOString(), now), true);
});
