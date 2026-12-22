import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  GEOMETRY_FLIPS,
  GEOMETRY_KINDS,
  GEOMETRY_TONES,
  geometryFor,
  otherGeometry,
} from "./geometry-seed.ts";

describe("geometryFor", () => {
  // Pinned: every account, member card and tile takes its look from this, so a change to the
  // hash would recolor all of them at once. Change these only on purpose.
  it("gives each seed the look it has always had", () => {
    assert.deepEqual(geometryFor(""), { kind: "rings", tone: "plum", flip: 0 });
    assert.deepEqual(geometryFor("Ada Lovelace"), { kind: "star", tone: "rose", flip: 2 });
    assert.deepEqual(geometryFor("Al-Fatihah"), { kind: "rays", tone: "plum", flip: 1 });
    assert.deepEqual(geometryFor("19"), { kind: "rings", tone: "teal", flip: 3 });
    assert.deepEqual(geometryFor("The Cow"), { kind: "petals", tone: "indigo", flip: 2 });
    assert.deepEqual(geometryFor("Final Testament"), { kind: "star", tone: "teal", flip: 0 });
  });

  it("picks from the lists for any seed", () => {
    for (const seed of ["a", "Appendix 1", "Sura 2", "الله", "x".repeat(500)]) {
      const pick = geometryFor(seed);
      assert.ok(GEOMETRY_KINDS.includes(pick.kind), seed);
      assert.ok(GEOMETRY_TONES.includes(pick.tone), seed);
      assert.ok(pick.flip >= 0 && pick.flip < GEOMETRY_FLIPS.length, seed);
    }
  });
});

describe("otherGeometry", () => {
  it("never gives back the pattern or the tone that stands", () => {
    for (const kind of GEOMETRY_KINDS) {
      for (const tone of GEOMETRY_TONES) {
        for (const at of [0, 0.5, 0.999]) {
          const next = otherGeometry({ kind, tone }, () => at);
          assert.ok(GEOMETRY_KINDS.includes(next.kind) && next.kind !== kind);
          assert.ok(GEOMETRY_TONES.includes(next.tone) && next.tone !== tone);
        }
      }
    }
  });
});
