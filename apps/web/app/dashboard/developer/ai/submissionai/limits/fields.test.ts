import assert from "node:assert/strict";
import { test } from "node:test";
import { limitValue, resetTargets } from "./fields.ts";

test("limit inputs reject fractions, negatives, unknown fields and excessive numbers", () => {
  for (const value of ["-1", "1.5", "1e3", "", "10001"])
    assert.equal(typeof limitValue("member_messages", value), "string");
  assert.equal(typeof limitValue("role", "1"), "string");
  assert.equal(typeof limitValue("member_per_minute", "0"), "string");
  assert.deepEqual(limitValue("member_messages", "0"), { key: "member_messages", value: 0 });
});

test("a spend is entered in dollars and kept in millionths of one", () => {
  assert.deepEqual(limitValue("service_microdollars", "20"), {
    key: "service_microdollars",
    value: 20_000_000,
  });
  assert.deepEqual(limitValue("service_overview_microdollars", "$8.50"), {
    key: "service_overview_microdollars",
    value: 8_500_000,
  });
  for (const value of ["-1", "1.234", "", "10000.01", "ten"])
    assert.equal(typeof limitValue("service_microdollars", value), "string");
});

test("an empty or malformed account selection never means reset everyone", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  assert.deepEqual(resetTargets(null), { ids: null });
  assert.deepEqual(resetTargets([id, id]), { ids: [id] });
  for (const selection of [
    undefined,
    [],
    "all",
    [null],
    ["member@example.com"],
    Array(101).fill(id),
  ])
    assert.equal(typeof resetTargets(selection), "string");
});
