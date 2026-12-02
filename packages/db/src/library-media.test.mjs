import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { LIBRARY_MEDIA, libraryMedia } from "./library-media.ts";

const dir = new URL("../supabase/migrations/", import.meta.url);
const migrations = readdirSync(dir)
  .filter((name) => name.endsWith(".sql"))
  .sort()
  .map((name) => readFileSync(new URL(name, dir), "utf8"));
/** The last statement of each kind in the migrations: the column's check and the bucket's types. */
const lastMatch = (pattern) => migrations.flatMap((sql) => [...sql.matchAll(pattern)]).at(-1)?.[0];
const check = lastMatch(/library_resources_media_type_check[^;]*/gi);
const bucket = lastMatch(
  /\('library',\s*'library'[^\]]*\]|allowed_mime_types\s*=\s*array\[[^\]]*\]\s*where id = 'library'/gi,
);
const quoted = (sql) =>
  [...new Set([...sql.matchAll(/'([a-z]+\/[a-z0-9.+-]+)'/g)].map((m) => m[1]))].sort();

test("the database's check and the bucket keep the types the code knows", () => {
  assert.ok(check, "no migration sets library_resources_media_type_check");
  assert.ok(bucket, "no migration sets the library bucket's types");
  const known = Object.keys(LIBRARY_MEDIA).sort();
  assert.deepEqual(quoted(check), known);
  assert.deepEqual(quoted(bucket), known);
});

test("nothing a browser would run is kept", () => {
  for (const type of Object.keys(LIBRARY_MEDIA)) assert.doesNotMatch(type, /html|svg|xml|script/);
  assert.equal(libraryMedia("text/html"), null);
  assert.equal(libraryMedia("constructor"), null);
  assert.equal(libraryMedia(null), null);
  assert.equal(libraryMedia("video/mp4")?.kind, "video");
});
