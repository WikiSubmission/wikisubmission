import assert from "node:assert/strict";
import { test } from "node:test";
import { askTopic } from "./questions.ts";

test("asks about words that name no topic", () => {
  assert.equal(askTopic("  black   holes "), "What does the Quran teach about black holes?");
});

test("asks a question as it was typed", () => {
  assert.equal(askTopic("why do we fast"), "why do we fast");
  assert.equal(askTopic("dinosaurs?"), "dinosaurs?");
});
