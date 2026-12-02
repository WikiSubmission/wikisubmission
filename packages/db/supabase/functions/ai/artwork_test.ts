import { assertEquals, assertThrows } from "@std/assert";
import {
  asConcept,
  briefFor,
  canvaRatio,
  choicesOf,
  composePrompt,
  directorRequest,
  pathFor,
  readImageInput,
  readRemoveInput,
  readSvg,
  sniffImage,
} from "./artwork.ts";
import { AiError } from "./errors.ts";

const PROMPTS = [
  { id: "house", parent_id: null, body: "House style.", size: "1024x1024" },
  {
    id: "card-backdrop",
    parent_id: "house",
    body: "A card about {topic}, {topic} again.",
    size: "1536x1024",
  },
  {
    id: "plain",
    parent_id: "house",
    body: "No placeholder here.",
    size: "1024x1536",
  },
];

Deno.test("a kind's prompt is the house prompt, then its own with the topic in place", () => {
  const { text, size } = composePrompt(PROMPTS, "card-backdrop", "Mercy");
  assertEquals(text, "House style.\n\nA card about Mercy, Mercy again.");
  assertEquals(size, "1536x1024");
});

Deno.test("a chain that never names the topic has it added at the end", () => {
  assertEquals(
    composePrompt(PROMPTS, "plain", "Patience").text,
    "House style.\n\nNo placeholder here.\n\nTopic: Patience.",
  );
});

Deno.test("the house prompt alone, an unknown kind, and a loop are refused", () => {
  assertThrows(() => composePrompt(PROMPTS, "house", "x"), AiError);
  assertThrows(() => composePrompt(PROMPTS, "nothing", "x"), AiError);
  const loop = [
    { id: "a", parent_id: "b", body: "A", size: "1024x1024" },
    { id: "b", parent_id: "a", body: "B", size: "1024x1024" },
  ];
  assertThrows(() => composePrompt(loop, "a", "x"), AiError);
});

Deno.test("the input is a kind's id and a topic in a phrase", () => {
  assertEquals(readImageInput({ prompt: "card-backdrop", topic: "  The   Cave " }), {
    prompt: "card-backdrop",
    topic: "The Cave",
  });
  assertThrows(() => readImageInput({ prompt: "Card Backdrop", topic: "x" }), AiError);
  assertThrows(() => readImageInput({ prompt: "card-backdrop", topic: " " }), AiError);
  assertThrows(() => readImageInput({ prompt: "card-backdrop", topic: "x".repeat(161) }), AiError);
});

Deno.test("the engine is openai or claude, and nothing else", () => {
  assertEquals(
    readImageInput({ prompt: "plain", topic: "Mercy", engine: "claude" }).engine,
    "claude",
  );
  assertEquals(readImageInput({ prompt: "plain", topic: "Mercy" }).engine, undefined);
  assertThrows(() => readImageInput({ prompt: "plain", topic: "Mercy", engine: "dalle" }), AiError);
});

Deno.test("an SVG is kept as drawn with its box and namespace, and refused with anything a page must not run", () => {
  const drawn = 'Here it is:\n<svg width="10" height="10"><path d="M0 0L10 10"/></svg>\nDone.';
  assertEquals(
    readSvg(drawn, "1536x1024"),
    '<svg viewBox="0 0 1536 1024" xmlns="http://www.w3.org/2000/svg" width="10" height="10"><path d="M0 0L10 10"/></svg>',
  );
  const own = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><use href="#a"/></svg>';
  assertThrows(() => readSvg(own, "1024x1024"), AiError);
  for (const bad of [
    "<svg><script>alert(1)</script></svg>",
    '<svg><a href="https://x.test"><path/></a></svg>',
    '<svg><image href="data:x"/></svg>',
    '<svg onload="x()"><path/></svg>',
    "no drawing here",
  ]) {
    assertThrows(() => readSvg(bad, "1024x1024"), AiError);
  }
});

Deno.test("a prompt named in another is put in its place, once written for all", () => {
  const prompts = [
    { id: "house", parent_id: null, body: "House, with {signature}.", size: "1024x1024" },
    { id: "signature", parent_id: null, body: "a quiet figure near {topic}", size: "1024x1024" },
    { id: "card-backdrop", parent_id: "house", body: "A card about {topic}.", size: "1536x1024" },
  ];
  assertEquals(
    composePrompt(prompts, "card-backdrop", "Mercy").text,
    "House, with a quiet figure near Mercy.\n\nA card about Mercy.",
  );
  assertThrows(() => composePrompt(prompts, "signature", "x"), AiError);
});

Deno.test("a name that is no prompt, or one that names itself, is refused", () => {
  const unknown = [
    { id: "house", parent_id: null, body: "House {nothing}.", size: "1024x1024" },
    { id: "card", parent_id: "house", body: "Card.", size: "1024x1024" },
  ];
  assertThrows(() => composePrompt(unknown, "card", "x"), AiError);
  const circle = [
    { id: "house", parent_id: null, body: "House {a}.", size: "1024x1024" },
    { id: "a", parent_id: null, body: "A {b}.", size: "1024x1024" },
    { id: "b", parent_id: null, body: "B {a}.", size: "1024x1024" },
    { id: "card", parent_id: "house", body: "Card.", size: "1024x1024" },
  ];
  assertThrows(() => composePrompt(circle, "card", "x"), AiError);
});

Deno.test("a prompt written as dashed lines is a set: each run takes one of them", () => {
  const prompts = [
    { id: "house", parent_id: null, body: "House. {view}", size: "1024x1024" },
    {
      id: "view",
      parent_id: null,
      body: "- From behind.\n- From above, near {topic}.",
      size: "1024x1024",
    },
    { id: "card", parent_id: "house", body: "Card about {topic}.", size: "1024x1024" },
  ];
  assertEquals(
    composePrompt(prompts, "card", "Mercy", { pick: () => 0 }).text,
    "House. From behind.\n\nCard about Mercy.",
  );
  assertEquals(
    composePrompt(prompts, "card", "Mercy", { pick: () => 1 }).text,
    "House. From above, near Mercy.\n\nCard about Mercy.",
  );
  // A pick out of range takes the last choice rather than nothing.
  assertEquals(
    composePrompt(prompts, "card", "Mercy", { pick: () => 9 }).text.includes("From above"),
    true,
  );
});

Deno.test("only a body that is all dashed lines is a set", () => {
  assertEquals(choicesOf("- One\n\n- Two "), ["One", "Two"]);
  assertEquals(choicesOf("A sentence.\n- and a line"), null);
  assertEquals(choicesOf(""), null);
});

Deno.test("{tone} is the palette asked for, indigo when none is", () => {
  const prompts = [
    { id: "house", parent_id: null, body: "House, cast in {tone}.", size: "1024x1024" },
    { id: "tone-indigo", parent_id: null, body: "deep indigo", size: "1024x1024" },
    { id: "tone-teal", parent_id: null, body: "cyan teal", size: "1024x1024" },
    { id: "card", parent_id: "house", body: "Card about {topic}.", size: "1024x1024" },
  ];
  assertEquals(
    composePrompt(prompts, "card", "Mercy").text.startsWith("House, cast in deep indigo."),
    true,
  );
  assertEquals(
    composePrompt(prompts, "card", "Mercy", { tone: "teal" }).text.startsWith(
      "House, cast in cyan teal.",
    ),
    true,
  );
  assertThrows(() => composePrompt(prompts, "card", "Mercy", { tone: "plaid" }), AiError);
  assertEquals(readImageInput({ prompt: "card", topic: "x", tone: "teal" }).tone, "teal");
  assertThrows(() => readImageInput({ prompt: "card", topic: "x", tone: "Teal!" }), AiError);
});

Deno.test("{concept} waits for the art director, who sees the topic and the prompt so far", () => {
  const prompts = [
    { id: "house", parent_id: null, body: "House.", size: "1024x1024" },
    {
      id: "card",
      parent_id: "house",
      body: "About {topic}. The scene: {concept}",
      size: "1024x1024",
    },
  ];
  const { text } = composePrompt(prompts, "card", "searching the Quran");
  assertEquals(text, "House.\n\nAbout searching the Quran. The scene: {concept}");
  const asked = directorRequest("Direct a card about {topic}.", text, "searching the Quran");
  assertEquals(asked.system, "Direct a card about searching the Quran.");
  assertEquals(asked.messages[0]?.content.includes("[the scene you write]"), true);
  assertEquals(asked.messages[0]?.content.includes("{concept}"), false);
});

Deno.test("the director's scene goes in as one short paragraph with no dashes", () => {
  assertEquals(
    asConcept("A lantern \u2014 low.\n\nThe figure kneels."),
    "A lantern, low. The figure kneels.",
  );
  assertEquals(asConcept("x".repeat(1400)).length, 1200);
});

Deno.test("creative direction is bounded and sent to the art director", () => {
  assertEquals(
    readImageInput({ prompt: "section", topic: "x", context: "  A  line\n\nof text. " }).context,
    "A line of text.",
  );
  assertEquals(
    "context" in readImageInput({ prompt: "section", topic: "x", context: "  " }),
    false,
  );
  assertThrows(
    () => readImageInput({ prompt: "section", topic: "x", context: "x".repeat(3001) }),
    AiError,
  );
  const without = directorRequest("Brief.", "Prompt {concept}", "Mercy");
  assertEquals(without.messages[0]?.content.includes("creative direction"), false);
  const withText = directorRequest("Brief.", "Prompt {concept}", "Mercy", "God is merciful.");
  assertEquals(withText.messages[0]?.content.includes("God is merciful."), true);
  const prompts = [
    { id: "house", parent_id: null, body: "House.", size: "1024x1024" },
    { id: "section", parent_id: "house", body: "About {topic}. {concept}", size: "1536x1024" },
  ];
  assertEquals(composePrompt(prompts, "section", "Mercy").text.includes("God is merciful"), false);
});

Deno.test("a kind is directed by its own brief alone, never the old shared one", () => {
  const briefs = [
    { id: "concept-brief", body: "Shared." },
    { id: "section-graphic-brief", body: " Sections. " },
  ];
  assertEquals(briefFor(briefs, "section-graphic"), "Sections.");
  assertEquals(briefFor(briefs, "card-backdrop"), undefined);
});

Deno.test("a transparent ground adds the kind's own prompt last, and only a kind that has one", () => {
  const prompts = [
    {
      id: "house",
      parent_id: null,
      body: "House, paint covers the sheet. {tone}",
      size: "1024x1024",
    },
    { id: "tone-indigo", parent_id: null, body: "indigo", size: "1024x1024" },
    { id: "section", parent_id: "house", body: "About {topic}.", size: "1536x1024" },
    {
      id: "section-transparent",
      parent_id: null,
      body: "Subjects alone, cast {tone}, about {topic}.",
      size: "1024x1024",
    },
    { id: "card", parent_id: "house", body: "Card about {topic}.", size: "1536x1024" },
  ];
  assertEquals(
    composePrompt(prompts, "section", "Mercy", { transparent: true }).text,
    "House, paint covers the sheet. indigo\n\nAbout Mercy.\n\nSubjects alone, cast indigo, about Mercy.",
  );
  assertEquals(composePrompt(prompts, "section", "Mercy").text.includes("Subjects alone"), false);
  assertThrows(() => composePrompt(prompts, "card", "Mercy", { transparent: true }), AiError);
  assertEquals(
    readImageInput({ prompt: "section", topic: "x", transparent: true }).transparent,
    true,
  );
  assertEquals("transparent" in readImageInput({ prompt: "section", topic: "x" }), false);
  assertEquals(
    "transparent" in readImageInput({ prompt: "section", topic: "x", transparent: "yes" }),
    false,
  );
});

Deno.test("a stored picture's path is its topic, with a version only when the name is taken", () => {
  assertEquals(pathFor("Figure praying", false, "image/webp"), "graphics/figure-praying.webp");
  assertEquals(
    pathFor("Figure praying", true, "image/png"),
    "graphics/figure-praying-transparent.png",
  );
  assertEquals(pathFor("Figure praying", false, "image/webp", 1), "graphics/figure-praying.webp");
  assertEquals(
    pathFor("Figure praying", false, "image/webp", 2),
    "graphics/figure-praying-v2.webp",
  );
  assertEquals(
    pathFor("Figure praying", true, "image/png", 3),
    "graphics/figure-praying-transparent-v3.png",
  );
  // The variant never appears, and neither does a run number.
  assertEquals(pathFor("Mercy", false, "image/webp").includes("section"), false);
  assertEquals(
    pathFor("  Mercy & Patience!  ", false, "image/webp"),
    "graphics/mercy-patience.webp",
  );
  assertEquals(pathFor("!!!", false, "image/webp"), "graphics/image.webp");
  assertEquals(pathFor("x".repeat(100), false, "image/webp"), `graphics/${"x".repeat(60)}.webp`);
});

Deno.test("a removal names one run by its key", () => {
  const key = "00000000-0000-4000-8000-000000000001";
  assertEquals(readRemoveInput({ id: key }), { id: key });
  assertThrows(() => readRemoveInput({}), AiError);
  assertThrows(() => readRemoveInput({ id: 7 }), AiError);
  assertThrows(() => readRemoveInput({ id: "7" }), AiError);
  assertThrows(() => readRemoveInput(null), AiError);
});

Deno.test("a prompt kind's pixel size asks Canva for the nearest aspect ratio", () => {
  assertEquals(canvaRatio("1024x1024"), "square");
  assertEquals(canvaRatio("1536x1024"), "landscape_3_2");
  assertEquals(canvaRatio("1024x1536"), "portrait_2_3");
  assertEquals(canvaRatio("2048x1024"), "landscape_2_1");
  assertEquals(canvaRatio("1600x900"), "landscape");
  assertEquals(canvaRatio("wide"), null);
});

Deno.test("a picture's type is read from its first bytes", () => {
  assertEquals(
    sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])),
    "image/png",
  );
  assertEquals(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");
  assertEquals(sniffImage(webp), "image/webp");
  assertEquals(sniffImage(new TextEncoder().encode("<svg></svg>")), null);
});

Deno.test("Canva is a named engine, and the others still are", () => {
  assertEquals(readImageInput({ prompt: "a", topic: "T", engine: "canva" }).engine, "canva");
  assertEquals(readImageInput({ prompt: "a", topic: "T", engine: "openai" }).engine, "openai");
  assertThrows(() => readImageInput({ prompt: "a", topic: "T", engine: "other" }), AiError);
});
