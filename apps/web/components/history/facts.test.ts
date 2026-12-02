import assert from "node:assert/strict";
import { test } from "node:test";
import { howFar, latestReadings, matches } from "./facts.ts";

const v = (extra: Partial<Parameters<typeof howFar>[0]>) => ({
  kind: "appendix" as const,
  ref: "1",
  progress: null,
  began: null,
  reached: null,
  ...extra,
});

test("a visit says how far it got", () => {
  assert.equal(howFar(v({ progress: 0.97 })), "Finished");
  assert.equal(howFar(v({ progress: 0.42 })), "42%");
  assert.equal(howFar(v({ kind: "introduction", ref: "introduction", progress: 0.1 })), "10%");
  assert.equal(howFar(v({ progress: null })), undefined);
  assert.equal(howFar(v({ progress: 0 })), undefined);
  assert.equal(howFar(v({ kind: "work", ref: "a-book", reached: "page:12" })), "Page 12");
  assert.equal(
    howFar(v({ kind: "work", ref: "a-post", reached: "text:3", progress: 0.4 })),
    "Page 3",
  );
  assert.equal(howFar(v({ kind: "work", ref: "a-talk", reached: "t:600", progress: 0.25 })), "25%");
});

test("a sura whose verses lead its row says nothing more until it is read through", () => {
  const sura = { kind: "chapter" as const, ref: "2" };
  assert.equal(howFar(v({ ...sura, began: "12", reached: "40", progress: 0.14 }), 286), undefined);
  assert.equal(howFar(v({ ...sura, began: "1", reached: "286", progress: 1 }), 286), "Finished");
});

test("every word typed must appear somewhere in the row", () => {
  assert.equal(matches("", "anything"), true);
  assert.equal(matches("  ", "anything"), true);
  assert.equal(matches("cow 255", "2:255", "The Heifer", "Sura 2 cow"), true);
  assert.equal(matches("heifer throne", "2:255", "The Heifer"), false);
  assert.equal(matches("HEIFER", "The Heifer"), true);
  assert.equal(matches("ibrahim", "Ibrāhīm"), true);
  assert.equal(matches("god", undefined, null, "God alone"), true);
});

test("the latest readings are the book's, each once, the latest first", () => {
  const list = [
    { kind: "chapter", ref: "2" },
    { kind: "work", ref: "a-book" },
    { kind: "verse", ref: "2:255" },
    { kind: "chapter", ref: "2" },
    { kind: "appendix", ref: "1" },
    { kind: "introduction", ref: "introduction" },
  ] as const;
  assert.deepEqual(
    latestReadings(list, 3).map((v) => `${v.kind} ${v.ref}`),
    ["chapter 2", "verse 2:255", "appendix 1"],
  );
  assert.deepEqual(latestReadings([], 4), []);
});
