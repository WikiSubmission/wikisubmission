// A Ping's random verse, without a database: a short one is chosen, titled by its key, and opens it.
import { assertEquals } from "@std/assert";
import { randomVerse } from "./worker.ts";

const verses = [
  { verse_index: 1, chapter_number: 1, verse_number: 1, english: "In the name of God." },
  {
    verse_index: 2,
    chapter_number: 2,
    verse_number: 282,
    english: Array(120).fill("word").join(" "),
  },
  { verse_index: 3, chapter_number: 2, verse_number: 153, english: "Be patient." },
];

function fakeDb() {
  return {
    from: () => {
      let index: number | null = null;
      const q = {
        select: () => q,
        order: () => q,
        limit: () => q,
        eq: (_: string, value: number) => {
          index = value;
          return q;
        },
        maybeSingle: () =>
          Promise.resolve({
            data:
              index === null
                ? verses[verses.length - 1]
                : (verses.find((v) => v.verse_index === index) ?? null),
            error: null,
          }),
      };
      return q;
    },
  } as never;
}

Deno.test("a ping's verse is short, its reference before it, and opens it", async () => {
  // The long verse is drawn first, then a short one.
  const draws = [0.4, 0.9];
  const payload = await randomVerse(fakeDb(), "test:verse:1", () => draws.shift() ?? 0);
  assertEquals(payload?.title, "Random verse");
  assertEquals(payload?.body, "[2:153] Be patient.");
  assertEquals(payload?.path, "/quran/2?verse=153");
  assertEquals(payload?.test, true);
});
