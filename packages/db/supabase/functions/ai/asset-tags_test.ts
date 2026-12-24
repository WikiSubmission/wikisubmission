import { assertEquals, assertThrows } from "@std/assert";
import { readTagRequest, validTags } from "./asset-tags.ts";

Deno.test("Studio quotes are separate from consent to send an asset", () => {
  assertEquals(readTagRequest({ quote: true }), { quote: true });
  const request = {
    id: "00000000-0000-4000-8000-000000000001",
    updated: "saved",
    model: "fast",
    budget: 4000,
    preview: "",
  };
  assertThrows(() => readTagRequest(request));
  assertThrows(() =>
    readTagRequest({ ...request, consent: true, preview: "https://example.org/private" }),
  );
  assertThrows(() =>
    readTagRequest({ ...request, consent: true, preview: "/9j/" + "a".repeat(96000) }),
  );
  assertEquals(readTagRequest({ ...request, consent: true }).quote, false);
});
Deno.test("a suggestion must be a short tag with evidence and cannot change rights, credits or themes", () => {
  const ocean = { field: "subjects", label: "Ocean", reason: "Breaking waves" };
  assertEquals(
    validTags([
      ocean,
      { ...ocean, label: " ocean " },
      ...["rights", "credit", "themes", "origin"].map((field) => ({ ...ocean, field })),
      { ...ocean, label: "A,B" },
      { ...ocean, label: "Beach", reason: "" },
      null,
    ]),
    [ocean],
  );
  assertThrows(() => validTags(null));
});
