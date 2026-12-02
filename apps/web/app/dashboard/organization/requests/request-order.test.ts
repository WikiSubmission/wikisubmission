import assert from "node:assert/strict";
import { test } from "node:test";
import { newestFirst } from "./request-order.ts";

test("orders mixed requests by event time without changing the input", () => {
  const items = [
    { kind: "permission", date: "2026-11-01" },
    { kind: "suggestion", date: "2026-11-03" },
    { kind: "permission", date: "2026-11-02" },
  ];
  assert.deepEqual(
    newestFirst(items, (item) => item.date).map((item) => item.kind),
    ["suggestion", "permission", "permission"],
  );
  assert.equal(items[0]?.date, "2026-11-01");
});

test("compares timestamps across time zones", () => {
  const items = ["2026-11-03T10:00:00+02:00", "2026-11-03T09:00:00Z"];
  assert.deepEqual(
    newestFirst(items, (item) => item),
    [items[1], items[0]],
  );
});
