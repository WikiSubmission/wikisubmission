import { assertEquals, assertThrows } from "@std/assert";
import { checkPassages } from "./passages.ts";

const runs = [
  { chapter: 12, from: 4, to: 40 },
  { chapter: 19, from: 41, to: 50 },
  { chapter: 21, from: 51, to: 71 },
];

Deno.test("passages within the tagged verses are kept in their order, ranges written short", () => {
  assertEquals(checkPassages(["12:4-6", "19:41", "12:30-30"], runs, 12), [
    "12:4-6",
    "19:41",
    "12:30",
  ]);
});

Deno.test("a passage outside the tagged verses, too long, or overlapping another is refused", () => {
  assertThrows(() => checkPassages(["12:4-6", "19:41", "2:1"], runs, 12), Error, "not within");
  assertThrows(() => checkPassages(["12:4-20", "19:41", "19:42"], runs, 12), Error, "longer");
  assertThrows(() => checkPassages(["12:4-6", "12:6-8", "19:41"], runs, 12), Error, "overlaps");
  assertThrows(() => checkPassages(["12:4", "19:41"], runs, 12), Error, "2 passages");
});

Deno.test("a subject named in two places opens on two passages, never one", () => {
  // Elisha: 6:86 and 38:48.
  const named = [
    { chapter: 6, from: 86, to: 86 },
    { chapter: 38, from: 48, to: 48 },
  ];
  assertEquals(checkPassages(["6:86", "38:48"], named, 40), ["6:86", "38:48"]);
  assertThrows(() => checkPassages(["6:86"], named, 40), Error, "a page opens with 2 to 8");
});
