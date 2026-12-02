import { assertEquals } from "@std/assert";
import { asksQuestion, mixed, placeIn, rankedForReaders, SOURCE_TURN } from "./search.ts";

Deno.test("a place in a work opens the recording's moment, the PDF's page in either spelling, else the part", () => {
  assertEquals(placeIn("12:34", 3), "?t=754");
  assertEquals(placeIn("1:02:03", 3), "?t=3723");
  assertEquals(placeIn("Page 36", 3), "?page=36");
  // A position's evidence writes the page as the Library's SQL says it, in lower case.
  assertEquals(placeIn("page 36", 3), "?page=36");
  assertEquals(placeIn("paragraph 4", 3), "?part=3#part-3");
});

Deno.test("the documents holding every word take turns by source, the rest keep their places", () => {
  const hit = (source: string, score: number, turns = true) => ({ hit: { source, score }, turns });
  const out = mixed([
    hit("newsletters", 0.72),
    hit("newsletters", 0.7),
    hit("newsletters", 0.69),
    hit("recordings", 0.685, false),
    hit("newsletters", 0.68),
    hit("recordings", 0.66),
  ]);
  // The recording that holds the words comes third, at the score of the place it takes; the one
  // matched by meaning alone stays fourth.
  assertEquals(
    out.map((h) => [h.source, h.score]),
    [
      ["newsletters", 0.72],
      ["newsletters", 0.7],
      ["recordings", 0.69],
      ["recordings", 0.685],
      ["newsletters", 0.68],
      ["newsletters", 0.66],
    ],
  );
  // One source alone keeps its order.
  const one = mixed([hit("a", 0.9), hit("a", 0.8), hit("a", 0.7)]);
  assertEquals(
    one.map((h) => h.score),
    [0.9, 0.8, 0.7],
  );
  assertEquals(SOURCE_TURN < 1, true);
});

Deno.test("words find the documents holding every one first; a question ranks by meaning", () => {
  const hit = (title: string, score: number, whole = false, exact = false) => ({
    source: "quran",
    title,
    score,
    whole,
    exact,
  });
  // "Cooperate matters righteousness": 5:2 holds all three words but sits far in meaning.
  const hits = [
    hit("2:177", 0.58),
    hit("38:28", 0.57),
    hit("5:2", 0.52, true),
    hit("1:1", 0.4, false, true),
  ];
  assertEquals(
    rankedForReaders(hits, true).map((h) => h.title),
    ["1:1", "5:2", "2:177", "38:28"],
  );
  assertEquals(
    rankedForReaders(hits, false).map((h) => h.title),
    ["1:1", "2:177", "38:28", "5:2"],
  );
  // The order holds by score, so a client sorting by it keeps it.
  const scores = rankedForReaders(hits, true).map((h) => h.score);
  assertEquals(
    scores,
    [...scores].sort((a, b) => b - a),
  );
  assertEquals(asksQuestion("What happens after death?"), true);
  assertEquals(asksQuestion("Cooperate matters righteousness"), false);
});
