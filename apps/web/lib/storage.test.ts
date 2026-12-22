import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { BOOKMARKS_KEY, parseBookmarks } from "./bookmarks/index.ts";
import { importGuestList } from "./guest-import.ts";
import { importFavorites, KEPT_FAVORITES } from "./music/favorites.ts";
import { localStore, sessionStore } from "./storage.ts";

function memory(): Storage {
  const kept = new Map<string, string>();
  return {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
    clear: () => kept.clear(),
    key: () => null,
    get length() {
      return kept.size;
    },
  };
}

const refused = (): Storage =>
  new Proxy({} as Storage, {
    get() {
      throw new Error("refused");
    },
  });

const globals = globalThis as { window?: unknown };
const had = globals.window;

beforeEach(() => {
  globals.window = { localStorage: memory(), sessionStorage: memory() };
});
afterEach(() => {
  globals.window = had;
});

const text = (raw: string | null) => raw ?? "none";

test("a string written is read back, and gone once removed", () => {
  assert.equal(localStore.write("k", "v"), true);
  assert.equal(localStore.read("k", text), "v");
  assert.equal(localStore.remove("k"), true);
  assert.equal(localStore.read("k", text), "none");
});

test("local and session storage are kept apart", () => {
  localStore.write("k", "local");
  sessionStore.write("k", "session");
  assert.equal(localStore.read("k", text), "local");
  assert.equal(sessionStore.read("k", text), "session");
});

test("JSON written is validated as it is read", () => {
  assert.equal(localStore.writeJson("k", { n: 1 }), true);
  assert.deepEqual(
    localStore.readJson("k", (d) => d),
    { n: 1 },
  );
  assert.equal(
    localStore.readJson("absent", (d) => d),
    null,
  );
});

test("a string that is not JSON reads as nothing kept", () => {
  localStore.write("k", "{not json");
  assert.equal(
    localStore.readJson("k", (d) => (d === null ? "none" : "some")),
    "none",
  );
});

test("a parse that throws on what was kept answers as for nothing kept", () => {
  localStore.write("k", "v");
  const parse = (raw: string | null) => {
    if (raw !== null) throw new Error("malformed");
    return "none";
  };
  assert.equal(localStore.read("k", parse), "none");
});

test("a value with no JSON is not written", () => {
  const round: Record<string, unknown> = {};
  round.self = round;
  assert.equal(localStore.writeJson("k", round), false);
  assert.equal(localStore.read("k", text), "none");
});

test("refused storage never throws", () => {
  globals.window = { localStorage: refused(), sessionStorage: refused() };
  for (const store of [localStore, sessionStore]) {
    assert.equal(store.read("k", text), "none");
    assert.equal(
      store.readJson("k", (d) => d),
      null,
    );
    assert.equal(store.write("k", "v"), false);
    assert.equal(store.writeJson("k", 1), false);
    assert.equal(store.remove("k"), false);
  }
});

test("no window, as on the server, reads as nothing kept", () => {
  globals.window = undefined;
  assert.equal(localStore.read("k", text), "none");
  assert.equal(localStore.write("k", "v"), false);
});

test("a full browser keeps guest bookmarks until the account has a durable copy", async () => {
  const bookmark = {
    kind: "verse",
    ref: "2:255",
    note: "read again",
    tags: ["study"],
    created_at: "2026-10-01T00:00:00Z",
  };
  localStore.writeJson(BOOKMARKS_KEY, [bookmark]);
  const storage = window.localStorage;
  const write = storage.setItem;
  storage.setItem = () => {
    throw new Error("full");
  };
  let uploads = 0;
  const attempt = () =>
    importGuestList(BOOKMARKS_KEY, "a", parseBookmarks, async () => {
      uploads++;
      throw new Error("offline");
    });
  await attempt();
  assert.equal(uploads, 0);
  assert.deepEqual(localStore.read(BOOKMARKS_KEY, parseBookmarks), [bookmark]);
  storage.setItem = write;
  await attempt();
  assert.equal(uploads, 1);
  assert.equal(storage.getItem(BOOKMARKS_KEY), null);
  assert.deepEqual(localStore.read(`${BOOKMARKS_KEY}:import:a`, parseBookmarks), [bookmark]);
});

test("failed favorites follow the first account across sign-out and retry only there", async () => {
  localStore.writeJson(KEPT_FAVORITES, ["new", "old"]);
  const sent: string[] = [];
  const upload = (account: string, fail = false) =>
    importFavorites(account, async () => async (id) => {
      sent.push(`${account}:${id}`);
      return !fail || id === "old";
    });
  assert.deepEqual(await upload("a", true), ["new"]);
  assert.equal(window.localStorage.getItem(KEPT_FAVORITES), null);
  localStore.writeJson(KEPT_FAVORITES, ["another"]);
  await upload("b");
  await upload("a");
  await upload("a");
  assert.deepEqual(sent, ["a:old", "a:new", "b:another", "a:new"]);
});
