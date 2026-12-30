import assert from "node:assert/strict";
import { test } from "node:test";
import {
  acceptOf,
  codeOf,
  fields,
  fileInfo,
  holds,
  kinds,
  lineOf,
  media,
  mediumIn,
  mixes,
  namesInZip,
  naturesOf,
  orderedShelves,
  rawHref,
  recitedParts,
  recitedTitle,
  type StudioFile,
  saysLanguage,
  subjectTiles,
  suraTitle,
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
test("a code is six capitals and digits led by a letter, however it is typed", () => {
  assert.equal(codeOf("M4X7QT"), "M4X7QT");
  assert.equal(codeOf("m4x7qt"), "M4X7QT");
  for (const other of ["4MX7QT", "M4X7Q", "M4X7QTB", "M4X0QT", "MAX7QT", "k3f9xq2m", "recent", ""])
    assert.equal(codeOf(other), null);
});
test("a file link is the code and the extension, whatever the file is called", () => {
  assert.equal(
    rawHref({ code: "M4X7QT", filename: "Dawn #1. A long name.WEBP" }),
    "/studio/raw/M4X7QT.webp",
  );
  assert.equal(rawHref({ code: "M4X7QT", filename: "Dawn" }), "/studio/raw/M4X7QT");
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

test("subjects across media share one tile and use a fresh picture when available", () => {
  const first = { id: "a", medium: "photo", mime: "image/jpeg", src: "a.jpg", subjects: ["Snow"] };
  const sea = { ...first, id: "b", subjects: ["Sea", "Waves"] };
  const sound = { ...first, id: "c", medium: "sound", mime: "audio/wav", subjects: ["sea"] };
  const clip = { ...sea, id: "d", medium: "footage", mime: "video/mp4", subjects: ["Sea"] };
  assert.deepEqual(subjectTiles([first, sea, sound, clip], [sea]), [
    { name: "Sea", cover: clip },
    { name: "Snow", cover: first },
    { name: "Waves", cover: sea },
  ]);
  assert.deepEqual(
    subjectTiles([sound, { ...first, src: null }, { ...sea, medium: "community" }], []),
    [],
  );
});

test("a picture appears only once and the front holds at most 24 subjects", () => {
  const files = Array.from({ length: 30 }, (_, i) => ({
    id: String(i),
    medium: "graphic",
    mime: "image/png",
    src: "a.png",
    subjects: [String(i), "Art"],
  }));
  const tiles = subjectTiles(files, []);
  assert.equal(tiles.length, 24);
  assert.equal(new Set(tiles.map((t) => t.cover.id)).size, 24);
});

test("a tile says each kind its files are, once, where kinds are mixed", () => {
  const clip = { mime: "video/mp4", medium: "community" };
  const picture = { mime: "image/png", medium: "community" };
  assert.deepEqual(naturesOf([clip, picture, clip]), ["video", "picture"]);
  assert.deepEqual(naturesOf([{ mime: "audio/mpeg", medium: "sound" }]), ["sound"]);
  assert.deepEqual(naturesOf([{ mime: "audio/mpeg", medium: "community" }]), ["music"]);
  assert.deepEqual(naturesOf([{ mime: "application/zip", medium: "template" }]), ["document"]);
  assert.deepEqual(naturesOf([{ mime: null, medium: "photo" }]), []);
  assert.ok(mixes(null) && mixes("community") && !mixes("graphic") && !mixes("footage"));
});

test("a recitation's card says its language, with the voice in the line beneath", () => {
  const title = recitedTitle("Persian", "Tina");
  assert.deepEqual(recitedParts(title), { title: "The Quran in Persian", reciter: "Tina" });
  assert.equal(recitedParts("Rain and wind"), null);
  assert.ok(
    saysLanguage(title, "Persian") && saysLanguage("Chapter 1, The Key (Persian)", "Persian"),
  );
  assert.ok(!saysLanguage("Voices of the Quran", "English"));
  assert.equal(suraTitle("Chapter 112, Absoluteness (English)"), "Chapter 112, Absoluteness");
});
