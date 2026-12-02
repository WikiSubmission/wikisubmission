import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cn } from "./cn.ts";

describe("cn", () => {
  it("lets a later manifest class replace an earlier one on the same scale", () => {
    assert.equal(cn("gap-sm", "gap-md"), "gap-md");
    assert.equal(cn("p-md", "p-sm"), "p-sm");
    assert.equal(cn("rounded-card", "rounded-pill"), "rounded-pill");
    assert.equal(cn("max-w-reading", "max-w-narrow"), "max-w-narrow");
    assert.equal(cn("h-hit", "h-hit-sm"), "h-hit-sm");
    assert.equal(cn("duration-fast", "duration-settle"), "duration-settle");
    assert.equal(cn("py-section-sm", "py-section-lg"), "py-section-lg");
    assert.equal(cn("z-sheet", "z-dock"), "z-dock");
  });

  it("keeps a type role and an ink tone, which are different properties", () => {
    assert.equal(cn("text-title", "text-ink-1"), "text-title text-ink-1");
    assert.equal(cn("text-title", "text-body"), "text-body");
  });

  it("keeps classes on different axes", () => {
    assert.equal(cn("px-md", "py-sm"), "px-md py-sm");
  });
});
