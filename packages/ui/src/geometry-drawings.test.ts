import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { GEOMETRY_MASKS } from "./geometry-drawings.ts";
import { GEOMETRY_KINDS } from "./geometry-seed.ts";

const css = readFileSync(new URL("./styles.css", import.meta.url), "utf8");

test("the stylesheet carries each pattern's mask exactly as it is drawn", () => {
  for (const kind of GEOMETRY_KINDS) {
    const rule = new RegExp(`\\.geometry-art-${kind} \\{\\s*--geometry-mask: ([^;]+);\\s*\\}`);
    assert.equal(rule.exec(css)?.[1], GEOMETRY_MASKS[kind], `.geometry-art-${kind} is stale`);
  }
});
