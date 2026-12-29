import { strict as assert } from "node:assert";
import { test } from "node:test";
import { createWsClient } from "@ws/db";
import { favoriteIds } from "./favorites.ts";

test("all favorites are read in stable order across the gateway limit", async () => {
  const calls: URL[] = [];
  const db = createWsClient({
    url: "https://example.test",
    key: "test",
    fetch: async (input) => {
      const url = new URL(String(input));
      calls.push(url);
      const start = Number(url.searchParams.get("offset"));
      return Response.json(
        Array.from({ length: start === 0 ? 1000 : 1 }, (_, i) => ({ track_id: String(start + i) })),
      );
    },
  });
  const ids = await favoriteIds(db, "owner");
  assert.equal(ids.length, 1001);
  assert.equal(ids.at(-1), "1000");
  assert.deepEqual(
    calls.map((url) => url.searchParams.get("offset")),
    ["0", "1000"],
  );
  for (const url of calls) {
    assert.equal(url.searchParams.get("order"), "created_at.desc,track_id.asc");
    assert.equal(url.searchParams.get("user_id"), "eq.owner");
    assert.equal(url.searchParams.get("limit"), "1000");
  }
});

test("a failed second page never replaces the account list with a partial one", async () => {
  const db = createWsClient({
    url: "https://example.test",
    key: "test",
    fetch: async (input) =>
      new URL(String(input)).searchParams.get("offset") === "0"
        ? Response.json(Array.from({ length: 1000 }, (_, i) => ({ track_id: String(i) })))
        : Response.json({ message: "read failed" }, { status: 400 }),
  });
  await assert.rejects(favoriteIds(db));
});
