import assert from "node:assert/strict";
import { test } from "node:test";
import { stepsToBase } from "./sheet-history.ts";

const held = new Set(["/tracks/new", "/tracks/1", "/tracks/2"]);

test("a record opened from its table is one step from it", () => {
  assert.equal(stepsToBase(["/", "/tracks", "/tracks/1"], 2, "/tracks", held), 1);
});

test("every page the sheet held is stepped over at once", () => {
  const paths = ["/tracks", "/tracks/new", "/tracks/1", "/tracks/2"];
  assert.equal(stepsToBase(paths, 3, "/tracks", held), 3);
});

test("a record opened by its own link has no table behind it", () => {
  assert.equal(stepsToBase(["/tracks/1"], 0, "/tracks", held), 0);
  assert.equal(stepsToBase(["/library", "/tracks/1"], 1, "/tracks", held), 0);
});

test("a page visited in between is never jumped over", () => {
  assert.equal(stepsToBase(["/tracks", "/library", "/tracks/1"], 2, "/tracks", held), 0);
  assert.equal(stepsToBase(["/tracks", null, "/tracks/1"], 2, "/tracks", held), 0);
});

test("entries ahead of the reader are not counted", () => {
  assert.equal(stepsToBase(["/tracks", "/tracks/1", "/tracks"], 1, "/tracks", held), 1);
});
