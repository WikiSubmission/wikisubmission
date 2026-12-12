import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { VERSE_COUNTS } from "../packages/quran/src/keys.ts";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const ios = "apps/ios/WikiSubmission/Features/Quran/";
const android = "apps/android/app/src/main/kotlin/org/wikisubmission/android/features/quran/";

test("both offline readers agree with every sura length", () => {
  assert.equal(VERSE_COUNTS.length, 114);
  for (const [file, pattern] of [
    [`${ios}VerseKey.swift`, /let counts: \[Int\] = \[([\d,\s]+)\]/],
    [`${android}VerseKey.kt`, /val counts: List<Int> =\s*listOf\(([\d,\s]+)\)/],
  ]) {
    const counts = read(file).match(pattern)?.[1].match(/\d+/g)?.map(Number);
    assert.deepEqual(counts, VERSE_COUNTS, file);
  }
});
