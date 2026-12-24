import { assertEquals, assertThrows } from "@std/assert";
import { studioGaps } from "../_shared/contract/index.ts";
import { readDetailsRequest, toolFor, validDetails } from "./studio-details.ts";

const photo = {
  title: "sea-1",
  filename: "sea-1.jpg",
  mime: "image/jpeg",
  medium: "photo",
  kind: "",
  description: "",
  subjects: [] as string[],
  moods: [] as string[],
  uses: [] as string[],
  details: {},
};

Deno.test("a request for a file's details carries a small picture or none", () => {
  const request = { id: "00000000-0000-4000-8000-000000000001", updated: "saved", preview: "" };
  assertEquals(readDetailsRequest(request), request);
  assertThrows(() => readDetailsRequest({ ...request, id: "x" }));
  assertThrows(() => readDetailsRequest({ ...request, preview: "https://example.org/private" }));
  assertThrows(() => readDetailsRequest({ ...request, preview: `/9j/${"a".repeat(96000)}` }));
});

Deno.test("only what is empty is asked for, and nothing a person must say", () => {
  assertEquals(studioGaps(photo), [
    "title",
    "description",
    "kind",
    "subjects",
    "moods",
    "uses",
    "framing",
    "light",
    "alt",
  ]);
  const said = { ...photo, title: "The sea", kind: "Landscape", subjects: ["Sea"] };
  assertEquals(studioGaps({ ...said, description: "Surf", details: { light: "Dusk" } }), [
    "moods",
    "uses",
    "framing",
    "alt",
  ]);
  assertEquals(studioGaps({ ...photo, mime: "audio/wav", medium: "sound" }), [
    "title",
    "subjects",
    "uses",
  ]);
  assertEquals(Object.keys(toolFor(["kind", "moods"], "photo").input_schema.properties), [
    "kind",
    "moods",
  ]);
  // A clip that can be seen can be described, so an empty answer is not one.
  const gaps = studioGaps({ ...photo, mime: "video/quicktime", medium: "community" });
  assertEquals(toolFor(gaps, "community").input_schema.required, [
    "title",
    "description",
    "subjects",
  ]);
});

Deno.test("an answer is kept only where it was asked for and fits", () => {
  const answer = {
    title: " The  sea ",
    kind: "Poster",
    subjects: ["Ocean", "ocean", "A,B", "", 4],
    description: "x".repeat(401),
    rights: "original",
    credit: "Someone",
    themes: ["Mercy"],
    light: "Dusk",
  };
  assertEquals(
    validDetails(answer, ["title", "kind", "subjects", "description", "moods"], "photo"),
    { title: "The sea", subjects: ["Ocean"] },
  );
  assertEquals(
    validDetails({ description: `A camp. ${"x".repeat(400)}` }, ["description"], "photo"),
    {
      description: "A camp.",
    },
  );
  assertEquals(validDetails({ kind: "Landscape" }, ["kind"], "photo"), { kind: "Landscape" });
  assertThrows(() => validDetails(null, ["title"], "photo"));
});

Deno.test("video samples stay separate and share one size limit", () => {
  const preview = ["/9j/a", "/9j/b", "/9j/c", "/9j/d", "/9j/e"];
  const request = { id: "00000000-0000-4000-8000-000000000001", updated: "saved", preview };
  assertEquals(readDetailsRequest(request), request);
  for (const frames of [
    [],
    preview.slice(1),
    [...preview, "/9j/a"],
    preview.map(() => `/9j/${"x".repeat(19200)}`),
    [...preview.slice(1), "https://example.org"],
  ]) {
    assertThrows(() => readDetailsRequest({ ...request, preview: frames }));
  }
});
Deno.test("video suggestions describe the scene and omit sample layout and verbose tags", () => {
  const gaps = ["description", "subjects", "uses"] as const;
  assertEquals(
    validDetails(
      {
        description: "Three stacked frames from one clip. The top two show a tent.",
        subjects: ["Tent", "subtitle text overlays", "a family sitting around a fire"],
        uses: ["Opening shot"],
      },
      gaps,
      "footage",
    ),
    { subjects: ["Tent"], uses: ["Opening shot"] },
  );
  assertEquals(validDetails({ description: "A man kneels beside a fire." }, gaps, "footage"), {
    description: "A man kneels beside a fire.",
  });
});
