import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { afterEach, beforeEach, test } from "node:test";
import { isStaleBuild, recoverPage, reloadPage, rememberNavigation } from "./stale-build.ts";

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

test("no page tells a browser it may answer with an old build's copy", () => {
  const { getCacheControlHeader } = createRequire(import.meta.url)(
    "next/dist/server/lib/cache-control.js",
  );
  assert.equal(getCacheControlHeader({ revalidate: 300, expire: 31_536_000 }), "s-maxage=300");
  // The build bundles this copy into the pages.
  const bundled = new URL(
    "../node_modules/next/dist/esm/server/lib/cache-control.js",
    import.meta.url,
  );
  assert.doesNotMatch(readFileSync(bundled, "utf8"), /stale-while-revalidate=/);
});

test("code mixed from two builds is told as a stale build", () => {
  for (const message of [
    "Minified React error; visit https://react.dev/errors/130?args[]=undefined&args[]=",
    "Element type is invalid: expected a string (for built-in components) but got: undefined.",
    "Module 981809 was instantiated because it was required from module 1, but the module factory is not available.",
  ]) {
    assert.equal(isStaleBuild(new Error(message)), true, message);
  }
  assert.equal(
    isStaleBuild(new Error("Minified React error; visit https://react.dev/errors/1301")),
    false,
  );
});

test("a missing file reloads once, and a second failure within the guard does not", () => {
  let reloads = 0;
  const reload = () => void reloads++;
  assert.equal(recoverPage(chunkError(), reload, 1_000_000), true);
  assert.equal(recoverPage(chunkError(), reload, 1_010_000), false);
  assert.equal(reloads, 1);
  // Past the guard, the next deploy's failure reloads again.
  assert.equal(recoverPage(chunkError(), reload, 1_040_000), true);
  assert.equal(reloads, 2);
});

test("a generic error on a direct load does not reload", () => {
  let reloads = 0;
  assert.equal(
    recoverPage(new Error("boom"), () => void reloads++, 1_000_000),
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
    recoverPage(chunkError(), () => void reloads++, 1_000_000),
    false,
  );
  assert.equal(reloads, 0);
});

test("a failed transition to the US communities page gets one fresh document", () => {
  const location = new URL("https://wikisubmission.org/communities");
  const destination = "/communities/areas/united-states";
  let loads = 0;
  const reload = () => void loads++;
  globals.window = { location, sessionStorage: memory() };
  rememberNavigation(destination, 100_000);
  location.pathname = destination;
  assert.equal(recoverPage(new Error("render failed"), reload, 101_000), true);
  assert.equal(recoverPage(new Error("render failed"), reload, 140_000), false);
  assert.equal(recoverPage(chunkError(), reload, 105_000), false);
  assert.equal(loads, 1);
});

test("unrelated, late, server and private page errors wait for the visitor", () => {
  const location = new URL("https://wikisubmission.org/communities");
  globals.window = { location, sessionStorage: memory() };
  for (const [target, path, delay, digest] of [
    ["https://example.org/music", "/music", 100, ""],
    ["/contact", "/library", 100, ""],
    ["/library?view=all", "/library", 100, ""],
    ["/music", "/music", 20_000, ""],
    ["/communities", "/communities", 100, "server"],
    ["/dashboard/member/settings", "/dashboard/member/settings", 100, ""],
  ] as const) {
    rememberNavigation(target, 100_000);
    location.pathname = path;
    assert.equal(
      recoverPage(
        Object.assign(new Error("failed"), { digest }),
        () => assert.fail(path),
        100_000 + delay,
      ),
      false,
    );
  }
});

test("manual retry reloads the exact address even after automatic recovery", () => {
  const address = "https://wikisubmission.org/communities/areas/united-states?q=a#content";
  const loads: string[] = [];
  const location = Object.assign(new URL(address), {
    reload(this: URL) {
      loads.push(this.href);
    },
  });
  globals.window = { location, sessionStorage: memory() };
  assert.equal(recoverPage(chunkError()), true);
  reloadPage();
  assert.deepEqual(loads, [address, address]);
});
