import assert from "node:assert/strict";
import { test } from "node:test";
import { leavesPage } from "./unsaved.ts";

const here = "https://example.test/dashboard/contributor/library/new?sort=title";

test("a link to another page leaves", () => {
  assert.equal(leavesPage("/dashboard/contributor/music", here), true);
  assert.equal(leavesPage("https://elsewhere.test/dashboard/contributor/library/new", here), true);
});

test("a place on the page, or the page sorted anew, does not leave", () => {
  assert.equal(leavesPage("#lyrics", here), false);
  assert.equal(leavesPage("?sort=artist", here), false);
});

test("an address for another app does not leave", () => {
  assert.equal(leavesPage("mailto:someone@example.test", here), false);
});
