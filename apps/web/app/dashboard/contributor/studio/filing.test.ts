import assert from "node:assert/strict";
import { test } from "node:test";
import type { Asset } from "../../../../lib/studio/index.ts";
import {
  adding,
  before,
  byChapter,
  detailing,
  fillable,
  fits,
  gapsOf,
  intoAlbum,
  keeping,
  movedTo,
  placesOf,
  readiness,
  removing,
  sharedDetail,
  sharedTags,
  standingOf,
  stillOpen,
} from "./filing.ts";

const asset = (id: string, over: Partial<Asset> = {}) =>
  ({
    id,
    title: id,
    filename: `${id} original.webp`,
    medium: "photo",
    mime: "image/webp",
    kind: "Landscape",
    origin: "captured",
    credit: "WikiSubmission",
    source: "A walk",
    rights: "original",
    terms: "Free to use",
    description: "A hill at dawn",
    subjects: ["Hills"],
    themes: [],
    moods: [],
    uses: [],
    details: {},
    state: "draft",
    ...over,
  }) as Asset;

test("an answer goes to the files without one, and to all once each has one", () => {
  const [a, b] = [asset("a"), asset("b", { credit: " " })];
  assert.deepEqual(standingOf([a, b], "credit"), {
    value: "WikiSubmission",
    differ: false,
    missing: 1,
    takes: [b],
  });
  const c = asset("c", { credit: "Another" });
  assert.deepEqual(standingOf([a, c], "credit"), {
    value: null,
    differ: true,
    missing: 0,
    takes: [a, c],
  });
});
test("rights left to check are no answer", () => {
  assert.deepEqual(gapsOf(asset("a", { rights: "pending" })), ["rights"]);
  assert.deepEqual(gapsOf(asset("a")), []);
});
test("a file goes live without tags, a description or how it was made", () => {
  const bare = asset("a", { description: "", subjects: [], origin: "" });
  assert.deepEqual(gapsOf(bare), []);
  assert.equal(readiness([bare]).ready.length, 1);
});
test("how files were made is never asked for, and once said goes first to those without it", () => {
  const files = [asset("a"), asset("b", { origin: "" })];
  const { value, differ, missing, takes } = standingOf(files, "origin");
  assert.deepEqual([value, differ, missing, takes.map((a) => a.id)], [null, true, 0, ["b"]]);
  assert.equal(standingOf([asset("a", { origin: "" })], "origin").differ, false);
});
test("a community share needs its file and whom to credit, and no more", () => {
  const share = asset("a", {
    medium: "community",
    kind: "",
    origin: "",
    source: "",
    rights: "pending",
    terms: "",
    description: "",
    subjects: [],
  });
  assert.deepEqual(gapsOf(share), []);
  assert.deepEqual(gapsOf({ ...share, credit: "", mime: null }), ["file", "credit"]);
  // Beside a photo, what it leaves unsaid is not the photo's answer.
  assert.deepEqual(standingOf([share, asset("b")], "terms").value, null);
  assert.equal(standingOf([share, asset("b", { terms: "" })], "terms").missing, 1);
});
test("the terms a file starts on are not said of a community share, and terms given are kept", () => {
  const started = asset("a", { terms: "Free to use with credit" });
  assert.deepEqual(movedTo(started, "community").patch, {
    medium: "community",
    kind: "",
    terms: "",
  });
  assert.deepEqual(movedTo(asset("a"), "community").patch, { medium: "community", kind: "" });
  assert.deepEqual(movedTo(started, "graphic").patch, { medium: "graphic", kind: "" });
  const share = asset("a", { medium: "community", terms: "" });
  assert.equal(movedTo(share, "photo").patch.terms, "Free to use with credit");
});
test("files of several media are never asked for a type their sentence does not hold", () => {
  const mixed = [asset("a", { kind: "" }), asset("b", { kind: "", medium: "sound", source: "" })];
  assert.equal(readiness(mixed).ask, "source");
  assert.equal(readiness(mixed.map((a) => ({ ...a, source: "Camera" }))).ask, null);
  assert.deepEqual(readiness(mixed).wants, ["what the sentence asks for", "a type"]);
  assert.equal(readiness([asset("a", { kind: "" })]).ask, "kind");
  assert.equal(readiness([asset("a"), asset("b", { terms: "" })]).ready.length, 1);
});
test("tags are added where they are lacking and taken from all, whatever their case", () => {
  const files = [asset("a"), asset("b", { subjects: ["hills", "Sea"] })];
  assert.deepEqual(sharedTags(files, "subjects"), ["Hills"]);
  assert.deepEqual(adding(files, "subjects", "sea"), [
    { id: "a", patch: { subjects: ["Hills", "sea"] } },
  ]);
  assert.deepEqual(
    removing(files, "subjects", "Hills").map((c) => c.patch.subjects),
    [[], ["Sea"]],
  );
});
test("a detail changes alone and an empty one is taken away", () => {
  const files = [asset("a", { details: { light: "Dawn", place: "Tucson" } })];
  assert.equal(sharedDetail(files, "light"), "Dawn");
  assert.deepEqual(detailing(files, "light", "")[0]?.patch.details, { place: "Tucson" });
  assert.equal(sharedDetail([...files, asset("b")], "light"), "");
});
test("an offer fills only what is still empty, and Undo returns only what it touched", () => {
  const a = asset("a", { mime: "image/jpeg", moods: [], details: { place: "Tucson" } });
  const kept = stillOpen(a, { subjects: ["Sun"], moods: ["Calm"], light: "Dawn", framing: "" });
  assert.deepEqual(kept, { moods: ["Calm"], light: "Dawn" });
  const change = keeping(a, kept);
  assert.deepEqual(change.patch, {
    moods: ["Calm"],
    details: { place: "Tucson", light: "Dawn" },
  });
  assert.deepEqual(before([a], [change]), [
    { id: "a", patch: { moods: [], details: { place: "Tucson" } } },
  ]);
});
test("a file is offered for filling while more than its name is open, once it has arrived", () => {
  const open = asset("a", { mime: "image/jpeg", subjects: [] });
  assert.ok(fillable(open));
  assert.ok(!fillable({ ...open, mime: null }));
  const said = { mime: "audio/wav", medium: "sound", subjects: ["Rain"], uses: ["Loop"] };
  assert.ok(!fillable(asset("a", { ...said, title: "rain", filename: "rain.wav" })));
});
test("a file's number is the one that differs between the names, never a year or a size", () => {
  assert.deepEqual(placesOf(["2026 cover 001 gold.png", "2026 cover 114 gold.png"]), [1, 114]);
  assert.deepEqual(placesOf(["1-1080.png", "2-1080.png", "cover.png"]), [1, 2, null]);
  assert.deepEqual(placesOf(["Sura 36.png"]), [36]);
  assert.deepEqual(placesOf(["12345.png", "0.png"]), [null, null]);
});
test("a file moved to a collection is of its category, and the archives take it as it is", () => {
  const a = asset("a", { place: null, filename: "sun.png", archival: false });
  assert.deepEqual(intoAlbum([a], { id: "x", shelf: "graphic" })[0]?.patch, {
    medium: "graphic",
    kind: "",
    album: "x",
    place: null,
  });
  assert.deepEqual(intoAlbum([a], { id: "x", shelf: "archives" })[0]?.patch, {
    archival: true,
    album: "x",
    place: null,
  });
  assert.ok(fits(a, "graphic") && !fits(a, "sound"));
});
test("a number already given is kept as a file goes into a collection", () => {
  const files = [
    asset("a", { filename: "7.png", place: 3 }),
    asset("b", { filename: "8.png", place: null }),
  ];
  assert.deepEqual(
    intoAlbum(files, { id: "x", shelf: "photo" }).map((c) => c.patch.place),
    [3, 8],
  );
});
test("files are named by chapter when each has a chapter's number, and only those not yet so", () => {
  const [a, b] = [
    asset("a", { place: 1 }),
    asset("b", { place: 2, title: "Chapter 2, The Heifer" }),
  ];
  const chapters = ["The Key", "The Heifer"];
  assert.deepEqual(byChapter([a, b], chapters), [
    { id: "a", patch: { title: "Chapter 1, The Key" } },
  ]);
  assert.deepEqual(byChapter([a, asset("c", { place: 3 })], chapters), []);
});
