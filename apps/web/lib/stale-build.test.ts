import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, test } from "node:test";
import { isStaleBuild, reloadStaleBuild } from "./stale-build.ts";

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

const globals = globalThis as { window?: unknown };
const had = globals.window;

beforeEach(() => {
  globals.window = { sessionStorage: memory() };
});
afterEach(() => {
  globals.window = had;
});

/** Turbopack's own failure: its message, renamed. */
function chunkError() {
  const error = new Error("Failed to load chunk /_next/static/chunks/0abc.js from module 123");
  error.name = "ChunkLoadError";
  return error;
}

test("every page error boundary handles missing code, including those inside a layout", () => {
  const app = new URL("../app/", import.meta.url);
  const boundaries = globSync(["**/error.tsx", "global-error.tsx"], { cwd: app });
  assert.ok(boundaries.includes("quran/error.tsx"));
  for (const path of boundaries) {
    assert.match(readFileSync(new URL(path, app), "utf8"), /\busePageRetry\(/, path);
  }
});

test("a file of the site's code that did not load is told from any other failure", () => {
  assert.equal(isStaleBuild(chunkError()), true);
  assert.equal(isStaleBuild(new Error("Loading CSS chunk 4 failed")), true);
  assert.equal(
    isStaleBuild(new TypeError("Failed to fetch dynamically imported module: /x.js")),
    true,
  );
  assert.equal(isStaleBuild(new Error("Cannot read properties of undefined")), false);
  assert.equal(isStaleBuild("ChunkLoadError"), false);
});

test("a missing file reloads once, and a second failure within the guard does not", () => {
  let reloads = 0;
  const reload = () => void reloads++;
  assert.equal(reloadStaleBuild(chunkError(), reload, 1_000_000), true);
  assert.equal(reloadStaleBuild(chunkError(), reload, 1_010_000), false);
  assert.equal(reloads, 1);
  // Past the guard, the next deploy's failure reloads again.
  assert.equal(reloadStaleBuild(chunkError(), reload, 1_040_000), true);
  assert.equal(reloads, 2);
});

test("any other failure never reloads", () => {
  let reloads = 0;
  assert.equal(
    reloadStaleBuild(new Error("boom"), () => void reloads++, 1_000_000),
    false,
  );
  assert.equal(reloads, 0);
});

test("a tab that refuses storage is never reloaded, since it could not stop a loop", () => {
  globals.window = {
    sessionStorage: new Proxy({} as Storage, {
      get() {
        throw new Error("refused");
      },
    }),
  };
  let reloads = 0;
  assert.equal(
    reloadStaleBuild(chunkError(), () => void reloads++, 1_000_000),
    false,
  );
  assert.equal(reloads, 0);
});
