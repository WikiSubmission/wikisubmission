import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clock, initial } from "./format.ts";

describe("initial", () => {
  it("takes the first letter of the name, in capitals", () => {
    assert.equal(initial("ada lovelace"), "A");
    assert.equal(initial("  Ada   King  Lovelace "), "A");
    assert.equal(initial("Plato"), "P");
  });

  it("keeps a letter outside the basic plane whole", () => {
    // A mathematical script capital is two code units; slicing by unit would split it.
    assert.equal(initial("\u{1D49C}da Byron"), "\u{1D49C}");
  });

  it("keeps a script with no capitals as it is", () => {
    assert.equal(initial("محمد علي"), "م");
  });

  it("stands a question mark in for no name", () => {
    assert.equal(initial(""), "?");
    assert.equal(initial("   "), "?");
  });
});

it("a length reads as a player counts it", () => {
  assert.equal(clock(7), "0:07");
  assert.equal(clock(187.9), "3:07");
  assert.equal(clock(3729), "1:02:09");
  assert.equal(clock(null), "");
  assert.equal(clock(Number.NaN), "");
});
