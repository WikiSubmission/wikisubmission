import assert from "node:assert/strict";
import { test } from "node:test";
import { type NamedTopic, topicsNamed } from "./topics-named.ts";

const t = (title: string, kind: NamedTopic["kind"] = "topic", positions = 1): NamedTopic => ({
  slug: title.toLowerCase().replace(/[^a-z]+/g, "-"),
  title,
  kind,
  positions,
});
const all = [
  t("Angels", "topic", 195),
  t("Moses", "figure"),
  t("Friday Prayer"),
  t("Contact Prayers", "theme", 40),
  t("God's Oneness", "topic", 90),
  t("The Night of Destiny"),
  t("Hadith and Sunna"),
];
const titles = (q: string) => topicsNamed(all, q).map((x) => x.title);

test("a query that is a topic's name names it", () => {
  assert.deepEqual(titles("angels"), ["Angels"]);
  assert.deepEqual(titles("Angel"), ["Angels"]);
  assert.deepEqual(titles("night of destiny"), ["The Night of Destiny"]);
});

test("a query holding a name close names it, a long question does not", () => {
  assert.deepEqual(titles("story of moses"), ["Moses"]);
  assert.deepEqual(titles("what did god tell moses about pharaoh and the sea"), []);
});

test("a weighty word of a short title names it, the most discussed first", () => {
  assert.deepEqual(titles("prayer"), ["Contact Prayers", "Friday Prayer"]);
  assert.deepEqual(titles("god"), []);
});

test("three at most, and nothing for nothing", () => {
  assert.equal(topicsNamed(all, "").length, 0);
  assert.ok(topicsNamed(all, "prayer").length <= 3);
});
