import assert from "node:assert/strict";
import { test } from "node:test";
import { markdownBlocks, markdownSpans as positioned, safeHref } from "./markdown.ts";

/** The parts without where each began, which the last test holds on its own. */
const bare = <T>(x: T): T => JSON.parse(JSON.stringify(x, (k, v) => (k === "at" ? undefined : v)));
const markdownSpans = (text: string) => bare(positioned(text));

test("links, bold and italic become spans", () => {
  assert.deepEqual(markdownSpans("Read **the [Quran](/quran)** _today_."), [
    { kind: "text", text: "Read " },
    {
      kind: "strong",
      children: [
        { kind: "text", text: "the " },
        { kind: "link", href: "/quran", children: [{ kind: "text", text: "Quran" }] },
      ],
    },
    { kind: "text", text: " " },
    { kind: "em", children: [{ kind: "text", text: "today" }] },
    { kind: "text", text: "." },
  ]);
});

test("a link that is not the site, https or an email stays words", () => {
  assert.deepEqual(markdownSpans("[Run](javascript:alert(1))"), [
    { kind: "text", text: "[Run](javascript:alert(1))" },
  ]);
  for (const href of ["//evil.example", "http://plain.example", "data:text/html,x", "/a b"])
    assert.equal(safeHref(href), false, href);
  for (const href of ["/quran/2", "https://apps.apple.com/app/id1", "mailto:a@b.org"])
    assert.equal(safeHref(href), true, href);
});

test("an underscore inside a word and an escaped star are letters", () => {
  assert.deepEqual(markdownSpans("snake_case_name and \\*not\\*"), [
    { kind: "text", text: "snake_case_name and *not*" },
  ]);
  assert.deepEqual(markdownSpans("2 * 3 * 4"), [{ kind: "text", text: "2 * 3 * 4" }]);
});

test("a blank line parts paragraphs; a run of items is a list; a newline breaks", () => {
  const blocks = bare(markdownBlocks("First\nline\n\n- one\n- two\n\nLast"));
  assert.equal(blocks.length, 3);
  assert.deepEqual(blocks[0], {
    kind: "paragraph",
    spans: [{ kind: "text", text: "First" }, { kind: "break" }, { kind: "text", text: "line" }],
  });
  assert.deepEqual(blocks[1], {
    kind: "list",
    items: [{ spans: [{ kind: "text", text: "one" }] }, { spans: [{ kind: "text", text: "two" }] }],
  });
});

test("no markup is HTML", () => {
  assert.deepEqual(markdownSpans("<b>hi</b>"), [{ kind: "text", text: "<b>hi</b>" }]);
});

test("each part keys itself by where it began", () => {
  assert.deepEqual(
    positioned("a **b** [c](/c)").map((s) => s.at),
    [0, 2, 7, 8],
  );
  assert.deepEqual(
    markdownBlocks("one\n\ntwo").map((b) => b.at),
    [0, 5],
  );
});
