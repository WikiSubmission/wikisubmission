/**
 * The world as the home page's map lays it flat: the Equal Earth projection, which keeps every
 * land at its true size, turned a little east so no community stands at an edge, cropped to where
 * people live. A point is said in the map's own cells, one halftone dot to a cell, from the top
 * leading corner. `scripts/world-land.mjs` draws the land on the same cells (`world-land.gen.ts`).
 */
const A = [1.340264, -0.081106, 0.000893, 0.003796] as const;
const M = Math.sqrt(3) / 2;
const RAD = Math.PI / 180;

/** The meridian at the map's middle. */
const MIDDLE = 12;
/** A cell's side, in the projection's own units: about two degrees at the equator. */
const CELL = 0.0315;
/** The projection's units at the map's top leading corner. */
const LEFT = -2.28;
const TOP = 1.29;

export const WORLD = { width: 144, height: 68 } as const;

/** Where a place stands on the map, in cells. */
export function onMap(latitude: number, longitude: number): { x: number; y: number } {
  const turned = ((((longitude - MIDDLE + 180) % 360) + 360) % 360) - 180;
  const l = Math.asin(M * Math.sin(latitude * RAD));
  const l2 = l * l;
  const l6 = l2 * l2 * l2;
  const x =
    (turned * RAD * Math.cos(l)) / (M * (A[0] + 3 * A[1] * l2 + l6 * (7 * A[2] + 9 * A[3] * l2)));
  const y = l * (A[0] + A[1] * l2 + l6 * (A[2] + A[3] * l2));
  return { x: (x - LEFT) / CELL, y: (TOP - y) / CELL };
}

/** The place at a point of the map; null outside the world's edge. */
export function fromMap(x: number, y: number): { latitude: number; longitude: number } | null {
  const py = TOP - y * CELL;
  let l = py / A[0];
  for (let i = 0; i < 12; i++) {
    const l2 = l * l;
    const l6 = l2 * l2 * l2;
    const f = l * (A[0] + A[1] * l2 + l6 * (A[2] + A[3] * l2)) - py;
    l -= f / (A[0] + 3 * A[1] * l2 + l6 * (7 * A[2] + 9 * A[3] * l2));
  }
  const sin = Math.sin(l) / M;
  if (Math.abs(sin) > 1) return null;
  const l2 = l * l;
  const l6 = l2 * l2 * l2;
  const turned =
    ((x * CELL + LEFT) * M * (A[0] + 3 * A[1] * l2 + l6 * (7 * A[2] + 9 * A[3] * l2))) /
    Math.cos(l) /
    RAD;
  if (Math.abs(turned) > 180) return null;
  return {
    latitude: Math.asin(sin) / RAD,
    longitude: ((((turned + MIDDLE + 180) % 360) + 360) % 360) - 180,
  };
}

/** A hairline of the map: a meridian by its longitude, or a parallel by its latitude. */
function line(points: ReadonlyArray<readonly [latitude: number, longitude: number]>): string {
  return points
    .map(([lat, lon], i) => {
      const { x, y } = onMap(lat, lon);
      return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join("");
}

/** The globe's meridians and parallels laid flat, a line every `step` degrees, as one path. */
export function graticule(step = 20): string {
  const lats = Array.from({ length: 37 }, (_, i) => i * 5 - 90);
  const lons = Array.from({ length: 73 }, (_, i) => MIDDLE - 179.9 + i * 4.997);
  const meridians = Array.from({ length: Math.floor(360 / step) + 1 }, (_, i) =>
    line(lats.map((lat) => [lat, Math.min(MIDDLE - 179.9 + i * step, MIDDLE + 179.9)] as const)),
  );
  const parallels = Array.from({ length: Math.floor(160 / step) + 1 }, (_, i) =>
    line(lons.map((lon) => [i * step - 80, lon] as const)),
  );
  return [...meridians, ...parallels].join("");
}
