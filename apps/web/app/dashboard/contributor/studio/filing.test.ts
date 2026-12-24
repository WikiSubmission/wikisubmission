import assert from "node:assert/strict";
import { test } from "node:test";
import {
  adding,
  before,
  detailing,
  gapsOf,
  keeping,
  newTo,
  readiness,
  removing,
  sharedDetail,
  sharedTags,
  standingOf,
} from "./filing.ts";
import type { Asset } from "./studio.ts";

const asset = (id: string, over: Partial<Asset> = {}) =>
  ({
    id,
    title: id,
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
    missing: 1,
    takes: [b],
  });
  const c = asset("c", { credit: "Another" });
  assert.deepEqual(standingOf([a, c], "credit"), { value: null, missing: 0, takes: [a, c] });
});
test("rights left to check are no answer", () => {
  assert.deepEqual(gapsOf(asset("a", { rights: "pending", description: "" })), [
    "rights",
    "description",
  ]);
  assert.deepEqual(gapsOf(asset("a")), []);
});
test("files of several media are never asked for a type their sentence does not hold", () => {
  const mixed = [asset("a", { kind: "" }), asset("b", { kind: "", medium: "sound", origin: "" })];
  assert.equal(readiness(mixed).ask, "origin");
  assert.equal(readiness(mixed.map((a) => ({ ...a, origin: "captured" }))).ask, null);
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
test("kept suggestions join the tags there are, and Undo returns only what they touched", () => {
  const a = asset("a");
  const found = [
    { field: "subjects", label: "HILLS", reason: "" },
    { field: "subjects", label: "Sun", reason: "" },
    { field: "moods", label: "Calm", reason: "" },
  ] as const;
  const kept = newTo(a, found);
  assert.equal(kept.length, 2);
  const change = keeping(a, kept);
  assert.deepEqual(change.patch, { subjects: ["Hills", "Sun"], moods: ["Calm"] });
  assert.deepEqual(before([a], [change]), [{ id: "a", patch: { subjects: ["Hills"], moods: [] } }]);
});
