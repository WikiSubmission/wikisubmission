import assert from "node:assert/strict";
import test from "node:test";
import { createWsClient } from "@ws/db";
import { worksPage } from "./filters.ts";
import { positionsPage } from "./positions/filters.ts";

function catalog() {
  const requests: URL[] = [];
  const db = createWsClient({
    url: "https://example.invalid",
    key: "fixture",
    fetch: async (input, init) => {
      const url = new URL(String(input));
      requests.push(url);
      const query = url.searchParams;
      if (url.pathname.endsWith("/library_shelves"))
        return Response.json([
          { id: "a", slug: "books", sort: "custom" },
          { id: "b", slug: "talks" },
          { id: "c", slug: "audio", parent_id: "b" },
          { id: "d", slug: "video", parent_id: "b" },
        ]);
      if (url.pathname.endsWith("/library_counts"))
        return Response.json([
          { shelf_id: "a", total: 1000 },
          { shelf_id: "c", total: 1 },
        ]);
      if (url.pathname.endsWith("/library_catalog") && query.get("select") !== "*")
        return Response.json(
          query.get("offset") === "1000"
            ? [{ shelf_id: "c", author: null }]
            : Array(1000).fill({ shelf_id: "a", author: "Writer" }),
        );
      if (init?.method === "HEAD")
        return new Response(null, { headers: { "content-range": "*/1" } });
      return Response.json([]);
    },
  });
  const listing = () =>
    requests.find(
      (url) => url.pathname.endsWith("/library_catalog") && url.searchParams.get("select") === "*",
    )?.searchParams;
  return { db, listing, requests };
}

test("Works searches every leaf and counts review items past the API limit", async () => {
  const { db, listing } = catalog();
  const page = await worksPage(db, { q: "words", sort: "date_desc", page: "999" });
  assert.equal(page.total, 1001);
  assert.equal(page.page, 21);
  assert.equal(page.gaps.credit, 1);
  assert.equal(listing()?.get("shelf_id"), "in.(a,c,d)");
  assert.match(listing()?.get("or") ?? "", /words/);
  assert.match(listing()?.get("order") ?? "", /^published_on.desc/);
});

test("A section spans its series while an empty shelf stays selected", async () => {
  const { db, listing } = catalog();
  const page = await worksPage(db, { section: "talks", gap: "credit" });
  assert.equal(page.total, 1);
  assert.equal(listing()?.get("shelf_id"), "in.(c,d)");
  const empty = await worksPage(db, { section: "talks", shelf: "video", gap: "credit" });
  assert.equal(empty.shelf?.id, "d");
  assert.equal(empty.total, 0);
  assert.equal(empty.gaps.credit, 0);
});

test("A single custom shelf keeps its saved order", async () => {
  const { db, listing } = catalog();
  const page = await worksPage(db, { section: "books" });
  assert.equal(page.shelf?.id, "a");
  assert.equal(listing()?.get("shelf_id"), "eq.a");
  assert.match(listing()?.get("order") ?? "", /^position.asc/);
});

test("Grouping a statement search skips the individual rows until a list is chosen", async () => {
  const { db, requests } = catalog();
  const grouped = await positionsPage(db, { q: "words", topic: "topics" });
  assert.equal(grouped.listing, false);
  const readsRows = () =>
    requests.some((url) => url.pathname.endsWith("/ai_positions") && url.searchParams.has("limit"));
  assert.equal(readsRows(), false);
  const results = await positionsPage(db, { q: "words" });
  assert.equal(results.listing, true);
  assert.equal(readsRows(), true);
});
