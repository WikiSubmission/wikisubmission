import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  briefId,
  canBeTransparent,
  GRAPHICS,
  isLocalBackend,
  promptsOf,
  tonesOf,
} from "./artwork.ts";

const row = (id: string, parent_id: string | null, body = "") => ({ id, parent_id, body });

const PROMPTS = [
  row("house", null, "House. {tone} {signature}"),
  row("signature", null, "Figure. {viewpoint}"),
  row("viewpoint", null, "- a\n- b"),
  row("composition", null, "- left\n- right"),
  row("panorama", null, "- wide"),
  row("treatment", null, "- glow"),
  row("card-backdrop", "house", "Card {topic}. {concept} {composition} {treatment}"),
  row("card-backdrop-brief", null, "Direct a card."),
  row("section-graphic", "house", "Section {topic}. {concept} {panorama} {treatment}"),
  row("section-graphic-brief", null, "Direct a section."),
  row("section-graphic-transparent", null, "Subjects alone."),
  row("tone-violet", null, "violet"),
  row("tone-sage", null, "sage"),
];

const ids = (rows: Array<{ id: string }>) => rows.map((r) => r.id);

describe("promptsOf", () => {
  test("a kind has its chain, the parts it names, and no other kind's", () => {
    assert.deepEqual(ids(promptsOf(PROMPTS, "card-backdrop")), [
      "house",
      "signature",
      "viewpoint",
      "composition",
      "treatment",
      "card-backdrop",
      "card-backdrop-brief",
    ]);
    assert.deepEqual(ids(promptsOf(PROMPTS, "section-graphic")), [
      "house",
      "signature",
      "viewpoint",
      "panorama",
      "treatment",
      "section-graphic",
      "section-graphic-brief",
      "section-graphic-transparent",
    ]);
  });

  test("the casts are listed apart, never among a kind's prompts", () => {
    assert.deepEqual(ids(tonesOf(PROMPTS)), ["tone-violet", "tone-sage"]);
    assert.equal(ids(promptsOf(PROMPTS, "card-backdrop")).includes("tone-violet"), false);
  });

  test("a kind is directed by its own brief or none, never by a shared one", () => {
    assert.equal(briefId(PROMPTS, "section-graphic"), "section-graphic-brief");
    assert.equal(briefId(PROMPTS, "card-backdrop"), "card-backdrop-brief");
    const bare = PROMPTS.filter((p) => p.id !== "card-backdrop-brief");
    assert.equal(briefId(bare, "card-backdrop"), null);
    // The retired shared row may linger in production; no kind lists it.
    const stray = [...PROMPTS, row("concept-brief", null, "Shared.")];
    for (const kind of GRAPHICS.variants)
      assert.equal(ids(promptsOf(stray, kind)).includes("concept-brief"), false);
  });

  test("a loop in the parents ends, and an unknown kind has nothing", () => {
    const loop = [row("a", "b"), row("b", "a")];
    assert.deepEqual(ids(promptsOf(loop, "a")), ["a", "b"]);
    assert.deepEqual(promptsOf(PROMPTS, "nothing"), []);
  });
});

describe("GRAPHICS", () => {
  test("the default is one of the variants, and no variant is listed twice", () => {
    assert.equal((GRAPHICS.variants as readonly string[]).includes(GRAPHICS.default), true);
    assert.equal(new Set(GRAPHICS.variants).size, GRAPHICS.variants.length);
  });

  test("only a kind with a transparent row can be drawn transparent", () => {
    assert.equal(canBeTransparent(PROMPTS, "section-graphic"), true);
    assert.equal(canBeTransparent(PROMPTS, "card-backdrop"), false);
  });

  test("filled backdrops and standalone graphics share the studio", () => {
    assert.equal((GRAPHICS.variants as readonly string[]).includes("card-backdrop"), true);
    assert.equal((GRAPHICS.variants as readonly string[]).includes("section-graphic"), true);
  });
});

describe("isLocalBackend", () => {
  test("a stack on this machine is local, production is not", () => {
    assert.equal(isLocalBackend("http://127.0.0.1:54321"), true);
    assert.equal(isLocalBackend("http://localhost:54321"), true);
    assert.equal(isLocalBackend("http://[::1]:54321"), true);
    assert.equal(isLocalBackend("http://api.localhost"), true);
    assert.equal(isLocalBackend("https://backend.wikisubmission.org"), false);
    assert.equal(isLocalBackend("not an address"), false);
  });
});
