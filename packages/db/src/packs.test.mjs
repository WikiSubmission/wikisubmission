import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isPackId,
  PACK_FORMAT,
  PACK_IDS,
  PACK_TABLES,
  packLines,
} from "../supabase/functions/_shared/contract/packs.ts";
import { buildCurrentPack, definitionHash, PACKS, packManifest, packTable } from "./packs.ts";

test("a table keeps its source's columns once and each row in their order, nothing else", () => {
  const table = packTable(
    [
      { verse_id: "1:1", english: "In the name of God", related: ["2:255"], added: 1 },
      { verse_id: "1:2", english: "Praise be to God", added: 2 },
    ],
    ["verse_id", "english", "related"],
  );
  assert.deepEqual(table.columns, ["verse_id", "english", "related"]);
  assert.deepEqual(table.rows, [
    ["1:1", "In the name of God", ["2:255"]],
    ["1:2", "Praise be to God", null],
  ]);
  assert.deepEqual(packTable([], ["verse_id"]), { columns: [], rows: [] });
});

test("every source names the columns it sends, each once", () => {
  for (const id of PACK_IDS)
    for (const source of PACKS[id].sources) {
      assert.ok(source.columns.length > 0, `${id} ${source.table}`);
      assert.ok(!source.columns.includes("*"), `${id} ${source.table}`);
      assert.equal(new Set(source.columns).size, source.columns.length, `${id} ${source.table}`);
    }
});

test("a pack is sent a line at a time: the header, each table's line and its rows, then the end", () => {
  const text = packLines({
    format: PACK_FORMAT,
    id: "communities",
    version: "v1",
    tables: {
      communities: { columns: ["id", "name"], rows: [["tucson", "Tucson"]] },
      online_communities: { columns: [], rows: [] },
    },
  });
  const lines = text
    .trimEnd()
    .split("\n")
    .map((l) => JSON.parse(l));
  assert.deepEqual(lines, [
    { format: PACK_FORMAT, id: "communities", version: "v1" },
    { table: "communities", columns: ["id", "name"] },
    ["tucson", "Tucson"],
    { table: "online_communities", columns: [] },
    { end: true, tables: { communities: 1, online_communities: 0 } },
  ]);
});

test("each pack reads exactly the tables the contract says it carries", () => {
  assert.deepEqual(Object.keys(PACK_TABLES).sort(), [...PACK_IDS].sort());
  for (const id of PACK_IDS) {
    assert.deepEqual(
      PACKS[id].sources.map((s) => s.table),
      PACK_TABLES[id],
      id,
    );
  }
});

test("a pack's definition is part of its version", () => {
  for (const id of PACK_IDS) assert.match(definitionHash(id), /^[0-9a-f]{8}$/);
  assert.equal(definitionHash("quran"), definitionHash("quran"));
  assert.notEqual(definitionHash("quran"), definitionHash("library"));
  // A column added to what a pack sends changes its version, so a phone holding the old bytes
  // takes the new ones.
  const before = definitionHash("communities");
  const source = PACKS.communities.sources.find((s) => s.table === "locations");
  const columns = source.columns;
  source.columns = [...columns, "added"];
  try {
    assert.notEqual(definitionHash("communities"), before);
  } finally {
    source.columns = columns;
  }
  assert.equal(definitionHash("communities"), before);
});

test("a pack reads and sends only the columns its sources name", async () => {
  const asked = [];
  const db = fakeDb(["a"], (table, select) => {
    if (select) asked.push([table, select]);
    return [{ id: "x", name: "X", added: "never sent" }];
  });
  const pack = await buildCurrentPack(db, "community-reference");
  assert.deepEqual(asked, [
    ["community_areas", "id, title, position, countries"],
    ["community_meetup_kinds", "id, title, position"],
  ]);
  assert.deepEqual(pack.tables.community_areas.columns, ["id", "title", "position", "countries"]);
  assert.deepEqual(pack.tables.community_areas.rows, [["x", null, null, null]]);
});

/**
 * A client that answers `content_revisions` from a list of versions in turn, and each table with
 * what `rows` gives for it and the columns asked (no rows, without it), one page each.
 */
function fakeDb(versions, rows = () => [], revisions = 0) {
  let asked = 0;
  const from = (table) => {
    let page = { data: [], error: null, count: 0 };
    const query = {
      // A count asks for no columns of its own; it is answered from the same rows.
      select: (columns, options) => {
        const data = rows(table, options?.head ? null : columns);
        page = { data: options?.head ? null : data, error: null, count: data.length };
        return query;
      },
      eq: () => query,
      gt: () => query,
      order: () => query,
      limit: () => Promise.resolve(page),
      range: () => Promise.resolve(page),
      // biome-ignore lint/suspicious/noThenProperty: a query is awaited as PostgREST's builder is.
      then: (resolve) => resolve(page),
    };
    return query;
  };
  return {
    from,
    rpc: (name, args) => {
      if (name !== "content_revisions") {
        const answer = { data: [], error: null, count: 0 };
        const call = {
          order: () => call,
          range: () => Promise.resolve(answer),
          // biome-ignore lint/suspicious/noThenProperty: a call is awaited as PostgREST's builder is.
          then: (resolve) => resolve(answer),
        };
        return call;
      }
      const changed = versions[Math.min(asked++, versions.length - 1)];
      return Promise.resolve({
        data: args.p_tables.map((t) => ({ table_name: t, revision: revisions, changed })),
        error: null,
      });
    },
  };
}

test("the manifest's version is the newest change, then the definition", async () => {
  const manifest = await packManifest(fakeDb(["0193"]));
  const communities = manifest.packs.find((p) => p.id === "communities");
  assert.equal(communities.version, `0193-r0.${definitionHash("communities")}`);
  assert.equal(communities.path, `/api/packs/communities?v=${communities.version}`);
  const none = await packManifest(fakeDb([null]));
  assert.equal(none.packs[0].version, `0-r0.${definitionHash(none.packs[0].id)}`);
});

test("a pack whose content changed while it was read is built again, and never mislabeled", async () => {
  const held = await buildCurrentPack(fakeDb(["a", "b", "b", "b"]), "communities");
  assert.equal(held.version, `b-r0.${definitionHash("communities")}`);
  await assert.rejects(
    buildCurrentPack(fakeDb(["a", "b", "c", "d", "e", "f"]), "communities"),
    /changed while it was built/,
  );
});

test("every pack names the tables that version it, and only packs are packs", () => {
  for (const [id, pack] of Object.entries(PACKS)) {
    assert.ok(isPackId(id));
    assert.ok(pack.sources.length > 0 && pack.versionedBy.length > 0, id);
  }
  assert.equal(isPackId("profiles"), false);
});

test("a table read short of its count is refused, never sent as the whole", async () => {
  const db = fakeDb(["a"], (table) => (table === "community_areas" ? [{ id: "x" }] : []));
  const from = db.from;
  db.from = (table) => {
    const query = from(table);
    const select = query.select;
    query.select = (columns, options) => {
      select(columns, options);
      // The count says two rows; every page holds one, as a server capping its pages would send.
      const page = options?.head ? { data: null, error: null, count: 2 } : null;
      // biome-ignore lint/suspicious/noThenProperty: a query is awaited as PostgREST's builder is.
      if (page) query.then = (resolve) => resolve(page);
      return query;
    };
    return query;
  };
  await assert.rejects(buildCurrentPack(db, "community-reference"), /read 1 rows of 2/);
});

test("a commit that keeps the newest change id still moves the version, by its revision", async () => {
  // An edit that took its id first and committed last leaves the newest id where it was.
  const before = await packManifest(fakeDb(["0193"], () => [], 4));
  const after = await packManifest(fakeDb(["0193"], () => [], 5));
  const id = (m) => m.packs.find((p) => p.id === "quran").version;
  assert.notEqual(id(before), id(after));
  const tables = PACKS.quran.versionedBy.length;
  assert.equal(id(after), `0193-r${5 * tables}.${definitionHash("quran")}`);
});
