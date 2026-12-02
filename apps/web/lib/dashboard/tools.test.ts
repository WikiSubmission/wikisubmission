import assert from "node:assert/strict";
import { test } from "node:test";
import { DESCRIPTION } from "../meta/page-meta.ts";
import { TOOLS } from "./tools.ts";

// Every tool's description is its page's meta description, which `pageMeta` refuses outside its
// bounds while developing: a page that throws on load. Held here, so CI says so first.
test("every tool's description is a page description's length", () => {
  for (const tool of TOOLS) {
    const n = tool.description.length;
    assert.ok(
      n >= DESCRIPTION.min && n <= DESCRIPTION.max,
      `${tool.id}'s description is ${n} characters; keep it between ${DESCRIPTION.min} and ${DESCRIPTION.max}`,
    );
  }
});
