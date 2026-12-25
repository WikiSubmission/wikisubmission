import assert from "node:assert/strict";
import { test } from "node:test";
import { fromMap, onMap, WORLD } from "./world.ts";
import { WORLD_LAND } from "./world-land.gen.ts";

const PLACES = {
  Vancouver: [49.28, -123.12],
  "Los Angeles": [34.05, -118.24],
  Oslo: [59.91, 10.75],
  Lagos: [6.52, 3.38],
  Bangalore: [12.97, 77.59],
  Auckland: [-36.85, 174.76],
  Hobart: [-42.88, 147.33],
} as const;

/** The cells the generated land covers, read back from its runs. */
const land = new Set(
  [...WORLD_LAND.matchAll(/M(\d+)\.5 (\d+)\.5h([\d.]+)/g)].flatMap(([, x, y, run]) =>
    Array.from({ length: Math.floor(Number(run)) + 1 }, (_, i) => `${Number(x) + i},${y}`),
  ),
);

test("a place stands on the map and is read back from where it stands", () => {
  for (const [name, [latitude, longitude]] of Object.entries(PLACES)) {
    const { x, y } = onMap(latitude, longitude);
    assert.ok(x > 0 && x < WORLD.width && y > 0 && y < WORLD.height, name);
    const back = fromMap(x, y);
    assert.ok(back, name);
    assert.ok(Math.abs(back.latitude - latitude) < 0.01, name);
    assert.ok(Math.abs(back.longitude - longitude) < 0.01, name);
  }
});

test("a place stands on the land drawn, or a cell from its shore", () => {
  for (const [name, [latitude, longitude]] of Object.entries(PLACES)) {
    const { x, y } = onMap(latitude, longitude);
    const near = [-1, 0, 1].some((dx) =>
      [-1, 0, 1].some((dy) => land.has(`${Math.floor(x) + dx},${Math.floor(y) + dy}`)),
    );
    assert.ok(near, name);
  }
  const { x, y } = onMap(0, -120);
  assert.ok(!land.has(`${Math.floor(x)},${Math.floor(y)}`), "the open Pacific");
});

test("a point past the world's edge is no place", () => {
  assert.equal(fromMap(-20, 0), null);
});

test("the far south is past the map's foot, so a place there goes by its name alone", () => {
  assert.ok(onMap(-53.16, -70.92).y > WORLD.height);
});
