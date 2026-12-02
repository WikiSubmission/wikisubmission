import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { type Block, blocksText, contextSpan, excerpt, runText } from "./documents.ts";

describe("runText", () => {
  test("is the text of a text run and nothing for a break, a tab, or a picture", () => {
    assert.equal(runText({ t: "word", b: true }), "word");
    assert.equal(runText({ br: true }), "");
    assert.equal(runText({ tab: true }), "");
    assert.equal(runText({ img: { id: "fig", w: 10, h: 10 } }), "");
  });
});

describe("blocksText", () => {
  test("joins every kind of block as plain lines", () => {
    const blocks: Block[] = [
      { kind: "heading", level: 1, runs: [{ t: "Title" }] },
      { kind: "paragraph", runs: [{ t: "One " }, { t: "two", i: true }] },
      { kind: "display", runs: [{ t: "19 x 6" }], numeric: true },
      {
        kind: "list",
        items: [{ marker: "1.", runs: [{ t: "first" }], value: [{ t: "19" }] }],
      },
      {
        kind: "table",
        rows: [[[{ t: "a" }], [{ t: "b" }]]],
        caption: [{ t: "Caption" }],
        notes: [[{ t: "Note" }]],
      },
      { kind: "quote", blocks: [{ kind: "paragraph", runs: [{ t: "Quoted" }] }] },
      { kind: "note", blocks: [{ kind: "paragraph", runs: [{ t: "Noted" }] }] },
      { kind: "figure", figure: "fig-1", width: 300, alt: "A picture" },
      { kind: "figure", figure: "fig-2", width: 300, alt: "Another picture" },
      { kind: "divider" },
    ];
    assert.deepEqual(blocksText(blocks).split("\n"), [
      "Title",
      "One two",
      "19 x 6",
      "1. first 19",
      "Caption",
      "a b",
      "Note",
      "Quoted",
      "Noted",
      "A picture",
      "Another picture",
      "",
    ]);
  });
});

describe("excerpt", () => {
  const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`);

  test("leaves a passage short enough to read whole", () => {
    const text = "  one   two three  ";
    assert.equal(excerpt(text, ["two"]), "one two three");
    assert.equal(excerpt(words(44).join(" "), ["w0"]), words(44).join(" "));
  });

  test("opens a few words before the first match and marks both cut edges", () => {
    const out = excerpt(words(100).join(" "), ["w50"], 12, 44);
    assert.equal(out, `… ${words(100).slice(38, 82).join(" ")} …`);
  });

  test("starts at the beginning when nothing matches, marking only the end", () => {
    const out = excerpt(words(100).join(" "), ["absent"], 12, 44);
    assert.equal(out, `${words(100).slice(0, 44).join(" ")} …`);
  });

  test("never runs past the end of the passage", () => {
    const out = excerpt(words(100).join(" "), ["w99"], 12, 44);
    assert.equal(out, `… ${words(100).slice(56, 100).join(" ")}`);
  });

  test("opens on the sentence that holds the match and ends on a whole sentence", () => {
    const text = [
      `${words(20).join(" ")}.`,
      `The ${words(8).join(" ")} mercy ${words(6).join(" ")}.`,
      `Then ${words(10).join(" ")}.`,
      `Last ${words(30).join(" ")}.`,
    ].join(" ");
    const out = excerpt(text, ["mercy"], 12, 44);
    assert.equal(
      out,
      `… The ${words(8).join(" ")} mercy ${words(6).join(" ")}. Then ${words(10).join(" ")}. …`,
    );
  });

  test("finishes a sentence a little past the length rather than cutting it", () => {
    const text = `${words(30).join(" ")} found ${words(18).join(" ")}. ${words(40).join(" ")}.`;
    const out = excerpt(text, ["found"], 12, 44);
    assert.ok(out.endsWith(`${words(18).at(-1)}. …`), out);
  });

  test("near the end, fills the room with the sentences before the match", () => {
    const text = `${words(50).join(" ")}. Before ${words(10).join(" ")}. The found end.`;
    const out = excerpt(text, ["found"], 12, 44);
    assert.equal(out, `… Before ${words(10).join(" ")}. The found end.`);
  });

  test("an abbreviation or an initial ends no sentence", () => {
    const abbreviated = ["See", "e.g.", "the", "found", "word.", ...words(20)];
    assert.equal(contextSpan(abbreviated, 3, 1, 10).start, 0);
    const named = [...words(10), "Dr.", "Khalifa", "found", "it.", ...words(40)];
    assert.equal(contextSpan(named, 12, 2, 20).start, 0);
  });

  test("a match late in a long sentence opens on as much of it as fits", () => {
    const text = `${words(40).join(" ")} found it. ${words(40).join(" ")}.`;
    assert.equal(excerpt(text, ["found"], 6, 20), `… ${words(40).slice(22).join(" ")} found it. …`);
  });

  test("a list's number ends no sentence", () => {
    const text = `${words(30).join(" ")}. 1. Unveil found here. 2. Expose ${words(4).join(" ")} (App. 24). 3. Last ${words(30).join(" ")}.`;
    const out = excerpt(text, ["found"], 6, 20);
    assert.equal(out, `… 1. Unveil found here. 2. Expose ${words(4).join(" ")} (App. 24). …`);
  });

  test("matches across case and curly quotes", () => {
    const all = [...words(60), "God’s", ...words(40)];
    const out = excerpt(all.join(" "), ["god's"], 12, 44);
    assert.ok(out.includes("God’s"));
    // The passage's last few words are finished rather than cut.
    assert.equal(out, `… ${all.slice(48).join(" ")}`);
  });
});
