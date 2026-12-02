import assert from "node:assert/strict";
import { test } from "node:test";
import { bandShade, linearLight, meanLight, SHADE_CEILING, SHADE_FLOOR } from "./picture-light.ts";

test("channels read as linear light, black none and white all", () => {
  assert.equal(linearLight(0), 0);
  assert.equal(linearLight(255), 1);
  assert.ok(Math.abs(linearLight(128) - 0.2158) < 0.001);
});

test("the mean light weighs green most, as WCAG does", () => {
  assert.equal(meanLight([255, 255, 255, 255, 0, 0, 0, 255]), 0.5);
  assert.ok(Math.abs(meanLight([0, 255, 0, 255]) - 0.7152) < 1e-9);
  assert.equal(meanLight([]), 0);
});

test("a dark band takes the floor, a bright one the ceiling, between them what 4.5:1 needs", () => {
  assert.equal(bandShade(0.05), SHADE_FLOOR);
  assert.equal(bandShade(0.95), SHADE_CEILING);
  const shade = bandShade(0.3);
  // White words on the shaded band reach 4.5:1.
  assert.ok(1.05 / (0.3 * (1 - shade) + 0.05) >= 4.5 - 1e-9);
  assert.equal(bandShade(Number.NaN), SHADE_FLOOR);
});
