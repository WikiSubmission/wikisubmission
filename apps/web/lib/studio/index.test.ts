import assert from "node:assert/strict";
import { test } from "node:test";
import { fields, fileInfo, kinds, media, terms } from "./index.ts";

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
