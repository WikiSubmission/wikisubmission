import assert from "node:assert/strict";
import { test } from "node:test";
import { DESCRIPTION } from "../meta/page-meta.ts";
import { levelAt, TABS, TOOLS, type Tool } from "./tools.ts";

// Every tool's description is its page's meta description, which `pageMeta` refuses outside its
// bounds while developing: a page that throws on load. Held here, so CI says so first.
test("every tool's description is a page description's length", () => {
  for (const tool of TOOLS) {
    const n = tool.description.length;
    assert.ok(
      n >= DESCRIPTION.min && n <= DESCRIPTION.max,
      `${tool.id}'s description is ${n} characters; keep it between ${DESCRIPTION.min} and ${DESCRIPTION.max}`,
    );
  }
});

test("every section has a glyph no other section has", () => {
  const seen = new Map<string, string>();
  for (const { id, glyph } of TABS) {
    assert.ok(!seen.has(glyph), `${id} has the glyph of ${seen.get(glyph)}`);
    seen.set(glyph, id);
  }
});

test("a page within a tool knows how far down it is", () => {
  const studio = TOOLS.find((t) => t.id === "studio") as Tool;
  const at = (path: string, query = "") => {
    const given = new URLSearchParams(query);
    return levelAt(studio, path, (key) => given.get(key));
  };
  assert.equal(at(studio.href).depth, 0);
  assert.equal(at(studio.href, "state=live").depth, 0);
  assert.equal(at(studio.href, "shelf=community").depth, 1);
  assert.equal(at(studio.href, "shelf=community&collection=a").depth, 2);
  assert.equal(at(`${studio.href}/a`).depth, 3);
  assert.notEqual(
    at(studio.href, "collection=a").key,
    at(studio.href, "collection=b").key,
    "two pages at one depth are told apart",
  );
  const sheet = TOOLS.find((t) => (t as Tool).records !== "page") as Tool;
  assert.equal(levelAt(sheet, `${sheet.href}/a`, () => null).depth, 0);
});
