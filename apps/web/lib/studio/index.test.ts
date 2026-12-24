import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ASK_FIRST,
  acceptOf,
  DEFAULT_TERMS,
  fields,
  fileInfo,
  holds,
  kinds,
  lineOf,
  linkable,
  media,
  mediumIn,
  namesInZip,
  orderedShelves,
  rawHref,
  type StudioFile,
  swapShelves,
  terms,
} from "./index.ts";

test("files open in the right starting medium and keep dots in the title", () => {
  assert.deepEqual(fileInfo("High.tide.MOV", 300), {
    title: "High.tide",
    medium: "footage",
    mime: "video/quicktime",
  });
  for (const [ext, medium] of [
    ["jpg", "photo"],
    ["flac", "sound"],
    ["zip", "template"],
  ]) {
    assert.equal(fileInfo(`Test.${ext}`, 1).medium, medium);
  }
});
test("a file starts in the category it is added to, where that holds such a file", () => {
  const image = { mime: "image/png", medium: "photo" };
  const sound = { mime: "audio/wav", medium: "sound" };
  assert.equal(mediumIn("graphic", image), "graphic");
  assert.equal(mediumIn("music", sound), "music");
  assert.equal(mediumIn("community", sound), "community");
  assert.equal(mediumIn("photo", sound), "sound");
  assert.equal(mediumIn("archives", image), "photo");
  assert.equal(mediumIn(null, image), "photo");
});
test("a category offers and takes its own types alone, and the broad ones take all", () => {
  assert.equal(acceptOf("footage"), ".mp4,.mov,.webm");
  assert.ok(acceptOf("graphic").endsWith(".pdf"));
  assert.ok(!holds("photo", "audio/wav"));
  for (const shelf of ["template", "community", "archives"] as const)
    assert.ok(holds(shelf, "audio/wav") && holds(shelf, "application/zip"));
});
test("unsupported and empty files do not reserve a draft", () => {
  for (const name of ["bad.exe", "bad.constructor", "png", ".mp4"])
    assert.ok(fileInfo(name, 1).error);
  assert.ok(fileInfo("empty.pdf", 0).error);
  assert.ok(fileInfo("huge.mp4", 4 * 1024 ** 3 + 1).error);
  assert.equal(fileInfo("limit.mp4", 4 * 1024 ** 3).medium, "footage");
});
test("tags preserve the first spelling, ignore empty entries and collapse whitespace", () => {
  assert.deepEqual(terms(" Light , , Ocean, light, morning   sun, Morning Sun, "), [
    "Light",
    "Ocean",
    "morning sun",
  ]);
});
test("every medium but a community share offers types and details, with archival material filed by medium", () => {
  for (const medium of Object.keys(media).filter((m) => m !== "community")) {
    assert.ok(kinds[medium]?.length);
    assert.ok(Object.keys(fields[medium] ?? {}).length);
  }
  assert.equal(media.archives, undefined);
});
test("a file of any kind free to use has a link other apps may point to", () => {
  const file = { mime: "image/webp", bytes: 150_000, rights: "original", terms: DEFAULT_TERMS };
  assert.ok(linkable(file));
  for (const mime of ["audio/mpeg", "video/mp4", "application/pdf", "application/zip"])
    assert.ok(linkable({ ...file, mime }), mime);
  assert.ok(linkable({ ...file, bytes: 500_000_000 }));
  for (const not of [
    { mime: null },
    { bytes: 500_000_001 },
    { rights: "reference" },
    { terms: "" },
    { terms: ASK_FIRST },
  ])
    assert.ok(!linkable({ ...file, ...not }), JSON.stringify(not));
  assert.equal(rawHref({ code: "x", filename: "Dawn #1. A long name.WEBP" }), "/studio/raw/x.webp");
  assert.equal(rawHref({ code: "x", filename: "Dawn" }), "/studio/raw/x");
});
test("files keep their names in a collection's ZIP, and no two share one", () => {
  const of = (filename: string, style = "") => ({ filename, style });
  assert.deepEqual(namesInZip([of("a.webp"), of("A.webp"), of("a.webp"), of("b/c.png")]), [
    "a.webp",
    "A 2.webp",
    "a 3.webp",
    "b_c.png",
  ]);
  assert.deepEqual(namesInZip([of("a.webp", "Night"), of("a.webp"), of("a.webp", "../x")]), [
    "Night/a.webp",
    "Other/a.webp",
    "__x/a.webp",
  ]);
});
test("a community share says which collection it is in, and any other file what it is", () => {
  const of = (medium: string, kind = "") =>
    ({
      mime: "video/mp4",
      medium,
      kind,
      collection: { title: "Dawn walks", picture: null },
    }) as StudioFile;
  assert.equal(lineOf(of("community")), "Dawn walks");
  assert.equal(lineOf(of("footage", "Landscape")), "Landscape");
  const { collection: _, ...alone } = of("community");
  assert.equal(lineOf(alone), "Community share");
});

test("moving visible shelves leaves hidden categories in place", () => {
  const order = orderedShelves(["photo", "sound", "footage"]);
  const moved = swapShelves(order, "photo", "footage");
  assert.deepEqual(moved.slice(0, 3), ["footage", "sound", "photo"]);
  assert.deepEqual(swapShelves(moved, "photo", "footage"), order);
  assert.equal(new Set(moved).size, 8);
});
