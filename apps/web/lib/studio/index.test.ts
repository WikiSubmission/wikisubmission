import assert from "node:assert/strict";
import { test } from "node:test";
import { acceptOf, fields, fileInfo, holds, kinds, media, mediumIn, terms } from "./index.ts";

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
