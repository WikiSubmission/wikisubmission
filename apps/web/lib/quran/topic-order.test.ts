import assert from "node:assert/strict";
import { test } from "node:test";
import { topicSort, topicsIn } from "./topic-order.ts";
import type { TopicSummary } from "./topics.ts";

const topic = (title: string, positions: number, works: number): TopicSummary => ({
  id: title,
  slug: title.toLowerCase(),
  title,
  kind: "topic",
  positions,
  works,
  passages: 0,
});
const topics = [topic("Mercy", 5, 9), topic("Abraham", 5, 1), topic("Zakat", 8, 2)];
const names = (...args: Parameters<typeof topicsIn>) => topicsIn(...args).map((t) => t.title);

test("orders every topic, a tie by name, and leaves the list it was given as it was", () => {
  assert.deepEqual(names(topics, "statements", ""), ["Zakat", "Abraham", "Mercy"]);
  assert.deepEqual(names(topics, "name", ""), ["Abraham", "Mercy", "Zakat"]);
  assert.deepEqual(names(topics, "works", ""), ["Mercy", "Zakat", "Abraham"]);
  assert.equal(topics[0]?.title, "Mercy");
});

test("finds a topic by part of its name, whatever the case", () => {
  assert.deepEqual(names(topics, "name", " MER "), ["Mercy"]);
  assert.deepEqual(names(topics, "name", "nothing"), []);
});

test("reads an order from the address, and no other", () => {
  assert.equal(topicSort("works"), "works");
  for (const raw of [undefined, "newest", "toString", ["name"]])
    assert.equal(topicSort(raw), "statements");
});
