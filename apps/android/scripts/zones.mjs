// Writes app/src/main/assets/zones.bin, the time zone at any point on Earth, from the same geo-tz
// boundaries the site reads a city's zone from (apps/web/lib/practices/zone.ts), so a city chosen
// on the phone is kept with the zone the site would give it. The full boundaries run to tens of
// megabytes; a city needs far less, so they are drawn into a quadtree of the map: a tile all one
// zone is one leaf, and a tile a border crosses is split, down to tiles about five kilometers
// across, each of which takes the zone at its center.
//
// The sea is one value, not geo-tz's nautical zones (Etc/GMT+5 and the rest, a strip each fifteen
// degrees wide), which a reader works out from the longitude as geo-tz draws them; splitting the
// oceans along those strips would be most of the file. A deepest tile that holds land and sea takes
// the land's zone, so a coastal city is never put at sea.
//
// The file: the magic "WSTZ", a version byte, the zone count and the zones' names (each a length
// and UTF-8 bytes), then the tree in preorder, each node a varint: 0 for a tile split in four
// (south west, south east, north west, north east), 1 for the sea, else the leaf's zone index
// plus two.
// `Zones.kt` reads it. Run `pnpm android zones` after geo-tz is upgraded on the site.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { find } from "geo-tz";

// geo-tz's own index, a quadtree on the same halvings as this one: a quadrant it lacks is open
// sea, and one it lists zones for is all that zone, so only quadrants a border is drawn through
// need sampling, and an island too small for the samples to hit is still found.
const geoTz = createRequire(import.meta.url).resolve("geo-tz");
const index = JSON.parse(
  readFileSync(new URL("../data/timezones.geojson.index.json", `file://${geoTz}`), "utf8"),
);

/** Splits stop here: 360 / 2^13 degrees of longitude, about 4.9 km at the equator. */
const DEEPEST = 13;
/** Shallower than this a tile is always split, since a few samples cannot speak for a continent. */
const SHALLOWEST = 5;
/** Samples a side, inside each tile, that must agree for it to be one leaf. */
const SAMPLES = 5;
/** Within a quadrant a border is drawn through, the sea is taken from samples only this deep, about 20 km across. */
const SEA_SAMPLED = 11;

const zones = [];
const indexOf = new Map();
const SEA = -1;
const named = (name) => {
  if (!name || name.startsWith("Etc/")) return SEA;
  let at = indexOf.get(name);
  if (at === undefined) {
    at = zones.length;
    zones.push(name);
    indexOf.set(name, at);
  }
  return at;
};
const zoneAt = (lat, lng) => named(find(lat, lng)[0]);

const out = [];
const varint = (n) => {
  while (n >= 0x80) {
    out.push((n & 0x7f) | 0x80);
    n >>>= 7;
  }
  out.push(n);
};

let leaves = 0;
const leaf = (zone) => {
  varint(zone + 2);
  leaves++;
};
// The index's quadrants by this tree's order: south west, south east, north west, north east.
const QUADRANTS = ["c", "d", "b", "a"];
const tile = (south, west, height, width, depth, node) => {
  // Open sea, or one zone throughout, as the index says.
  if (node === undefined) return leaf(SEA);
  if (Array.isArray(node)) {
    const name = index.timezones[node[0]];
    return leaf(named(name));
  }
  const drawn = node.pos >= 0 && node.len;
  const middle = zoneAt(south + height / 2, west + width / 2);
  const seen = [];
  for (let i = 0; i < SAMPLES; i++) {
    for (let j = 0; j < SAMPLES; j++) {
      seen.push(
        zoneAt(south + (height * (i + 0.5)) / SAMPLES, west + (width * (j + 0.5)) / SAMPLES),
      );
    }
  }
  if (depth === DEEPEST) {
    // The zone at the center, unless that is the sea and land is in the tile: then the land's.
    if (middle !== SEA) return leaf(middle);
    const land = seen.filter((z) => z !== SEA);
    if (!land.length) return leaf(SEA);
    const counts = new Map();
    for (const z of land) counts.set(z, (counts.get(z) ?? 0) + 1);
    return leaf([...counts].sort((a, b) => b[1] - a[1])[0][0]);
  }
  // Sea throughout by the samples is believed only in a small tile, since an island may lie between them.
  if (
    depth >= SHALLOWEST &&
    seen.every((z) => z === middle) &&
    (middle !== SEA || depth >= SEA_SAMPLED)
  )
    return leaf(middle);
  varint(0);
  const h = height / 2;
  const w = width / 2;
  // Past the index's last quadrant, its children are the drawn quadrant again.
  const child = (i) => (drawn ? node : node[QUADRANTS[i]]);
  tile(south, west, h, w, depth + 1, child(0));
  tile(south, west + w, h, w, depth + 1, child(1));
  tile(south + h, west, h, w, depth + 1, child(2));
  tile(south + h, west + w, h, w, depth + 1, child(3));
};

const began = Date.now();
tile(-90, -180, 180, 360, 0, index.lookup);

const head = [..."WSTZ"].map((c) => c.charCodeAt(0));
head.push(1);
const names = [];
const pushVarint = (target, n) => {
  while (n >= 0x80) {
    target.push((n & 0x7f) | 0x80);
    n >>>= 7;
  }
  target.push(n);
};
pushVarint(names, zones.length);
for (const zone of zones) {
  const bytes = Buffer.from(zone, "utf8");
  pushVarint(names, bytes.length);
  names.push(...bytes);
}
const file = Buffer.from([...head, ...names, ...out]);
writeFileSync(new URL("../app/src/main/assets/zones.bin", import.meta.url), file);
console.log(
  `android zones: ${zones.length} zones, ${leaves} leaves, ${(file.length / 1024).toFixed(0)} KB in ${((Date.now() - began) / 1000).toFixed(0)} s`,
);
