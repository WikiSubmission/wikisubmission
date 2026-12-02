// The Quran's text as the Daily reading's writer checks it: names, quotations and dashes.
import { assert, assertEquals } from "@std/assert";
import {
  DASH,
  names,
  outsideQuotations,
  plainVerse,
  quotationsIn,
  standsIn,
} from "./quran-text.ts";

const VERSE =
  'They produced his shirt with fake blood on it. He said, "Indeed, you have conspired with each other to commit a certain scheme. All I can do is resort to a quiet patience.±"';

Deno.test("a quotation stands in a verse word for word, as whole words", () => {
  assert(standsIn(VERSE, "All I can do is resort to a quiet patience."));
  assert(standsIn(VERSE, "a quiet patience,"));
  // The first letter's case and the verse's own quotation marks aside, nothing else.
  assert(standsIn(VERSE, "Indeed, you have conspired"));
  assert(standsIn(VERSE, "indeed, you have conspired"));
  assert(!standsIn(VERSE, "All I can do is resort to quiet patience."));
  assert(!standsIn(VERSE, "ndeed, you have"));
  assert(!standsIn(VERSE, "  "));
});

Deno.test("a text's quotations, and its words outside them", () => {
  const text = 'He said, "All I can do is resort to a quiet patience," and “May GOD help me.”';
  assertEquals(quotationsIn(text), [
    "All I can do is resort to a quiet patience,",
    "May GOD help me.",
  ]);
  assertEquals(outsideQuotations(text).replace(/\s+/g, " ").trim(), "He said, and");
});

Deno.test("a name is found whole, accents and case aside; a dash is never the voice's", () => {
  assert(names("To Thamûd we sent their brother Sãleh.", "Saleh"));
  assert(!names("The Salehs came.", "Saleh"));
  assertEquals(
    plainVerse("  In the name of GOD,±  Most Gracious "),
    "In the name of GOD, Most Gracious",
  );
  assert(DASH.test("7:11-12"));
  assert(DASH.test("a boy - and"));
  assert(!DASH.test("Zul-Qarnain"));
});
