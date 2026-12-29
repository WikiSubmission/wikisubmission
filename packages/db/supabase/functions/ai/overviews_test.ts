// What makes an overview worth showing. The overview task itself, its stored rows and its
// allowances are checked through the handler, in index_test.ts.
import { assertEquals } from "@std/assert";
import { isUseful } from "./overviews.ts";

Deno.test("an overview says whether it is worth showing", () => {
  const verse = [{ kind: "verse" as const, label: "6:12", chapter: 6, verse: 12 }];
  const long = "Mercy runs through the Quran from its first verse. ".repeat(4);
  assertEquals(isUseful({ text: long, sources: verse }), true);
  const notes = verse.map((v) => ({ ...v, note: true as const, footnote: 1 }));
  assertEquals(isUseful({ text: long, sources: notes }), false);
  assertEquals(isUseful({ text: long, sources: [...notes, ...verse] }), true);
  assertEquals(
    isUseful({ text: "I do not know what the Quran says about this.".repeat(4), sources: verse }),
    false,
  );
  assertEquals(isUseful({ text: long, sources: [] }), false);
  assertEquals(isUseful({ text: "Too short (6:12).", sources: verse }), false);
});
