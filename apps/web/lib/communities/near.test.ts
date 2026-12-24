import assert from "node:assert/strict";
import { test } from "node:test";
import {
  alsoNear,
  byNearness,
  countryNear,
  homeArea,
  homePlaces,
  kmBetween,
  nearFirst,
  nearIds,
  ownFirst,
  type Placed,
} from "./near.ts";

const place = (
  id: string,
  area: string,
  country: string,
  latitude: number | null,
  longitude: number | null,
): Placed => ({ id, area, country, latitude, longitude });

const tucson = place("tucson", "united_states", "US", 32.22, -110.97);
const phoenix = place("phx", "united_states", "US", 33.45, -112.07);
const la = place("la", "united_states", "US", 34.05, -118.24);
const toronto = place("toronto", "canada", "CA", 43.65, -79.38);
const dubai = place("dubai", "middle_east", "AE", 25.2, 55.27);
const nowhere = place("nowhere", "middle_east", "AE", null, null);
const all = [tucson, phoenix, la, toronto, dubai, nowhere];

const groups = [
  { area: "united_states", rows: [la, phoenix, tucson] },
  { area: "canada", rows: [toronto] },
  { area: "middle_east", rows: [dubai, nowhere] },
];
const areas = [
  { id: "united_states", countries: ["US"] },
  { id: "canada", countries: ["CA"] },
  { id: "middle_east", countries: ["AE", "SA"] },
];

const inTucson = { latitude: 32.25, longitude: -110.95 };
const inToronto = { latitude: 43.7, longitude: -79.4 };

test("kmBetween measures the great circle", () => {
  const km = kmBetween(
    { latitude: 32.22, longitude: -110.97 },
    { latitude: 33.45, longitude: -112.07 },
  );
  assert.ok(km > 160 && km < 180, String(km));
  assert.equal(kmBetween(inTucson, inTucson), 0);
});

test("nearIds keeps those within a drive, nearest first", () => {
  assert.deepEqual(nearIds(all, inTucson), ["tucson", "phx"]);
  assert.deepEqual(nearIds(all, null), []);
});

test("nearFirst: a drive away first, then the reader's country by distance, then the order", () => {
  assert.deepEqual(
    nearFirst([la, phoenix, tucson], inTucson).map((c) => c.id),
    ["tucson", "phx", "la"],
  );
  // From Los Angeles the Bay Area, past a drive, still comes before the farther Tucson.
  const bay = place("bay", "united_states", "US", 37.77, -122.42);
  const fromLa = { latitude: 34.05, longitude: -118.24 };
  assert.deepEqual(
    nearFirst([la, tucson, bay], fromLa, { country: "US" }).map((c) => c.id),
    ["la", "bay", "tucson"],
  );
  // Another country's places past a drive keep the order a keeper set: from Salt Lake, Toronto
  // stays ahead of the nearer Vancouver.
  const toronto = place("toronto", "canada", "CA", 43.65, -79.38);
  const vancouver = place("vancouver", "canada", "CA", 49.28, -123.12);
  assert.deepEqual(
    nearFirst([toronto, vancouver], { latitude: 40.76, longitude: -111.89 }, { country: "US" }).map(
      (c) => c.id,
    ),
    ["toronto", "vancouver"],
  );
  assert.deepEqual(
    nearFirst([la, phoenix, tucson], null).map((c) => c.id),
    ["la", "phx", "tucson"],
  );
});

test("alsoNear names those a drive away, then the rest of the country, nearest first", () => {
  const bay = place("bay", "united_states", "US", 37.77, -122.42);
  const toronto = place("toronto", "canada", "CA", 43.65, -79.38);
  const pasadena = place("pasadena", "united_states", "US", 34.15, -118.14);
  assert.deepEqual(
    alsoNear([la], [la, tucson, bay, toronto, pasadena, phoenix]).map((c) => c.id),
    ["pasadena", "bay", "phx", "tucson"],
  );
  assert.deepEqual(
    alsoNear([la], [la, tucson, bay], { max: 1 }).map((c) => c.id),
    ["bay"],
  );
});

test("alsoNear of a vicinity reads from the nearest of its places and names none of them", () => {
  const bay = place("bay", "united_states", "US", 37.77, -122.42);
  const toronto = place("toronto", "canada", "CA", 43.65, -79.38);
  const unplaced = {
    ...place("unplaced", "united_states", "US", 0, 0),
    latitude: null,
    longitude: null,
  };
  assert.deepEqual(
    alsoNear([la, tucson, unplaced], [la, tucson, unplaced, bay, toronto, phoenix]).map(
      (c) => c.id,
    ),
    ["phx", "bay"],
  );
  assert.deepEqual(alsoNear([unplaced], [la, unplaced]), []);
});

test("byNearness puts the person's own area first", () => {
  const order = byNearness(groups, { here: inTucson, own: "dubai" }).map((g) => g.area);
  assert.deepEqual(order, ["middle_east", "united_states", "canada"]);
});

test("byNearness then orders by the nearest community to the city", () => {
  assert.deepEqual(
    byNearness(groups, { here: inToronto }).map((g) => g.area),
    ["canada", "united_states", "middle_east"],
  );
});

test("byNearness falls back to the country, then the areas' order", () => {
  assert.deepEqual(
    byNearness(groups, { country: "ae" }).map((g) => g.area),
    ["middle_east", "united_states", "canada"],
  );
  assert.deepEqual(
    byNearness(groups, {}).map((g) => g.area),
    ["united_states", "canada", "middle_east"],
  );
});

test("homeArea is the community's area, else the country's, else none", () => {
  assert.equal(homeArea(groups, areas, { own: "toronto", country: "US" }), "canada");
  assert.equal(homeArea(groups, areas, { country: "SA" }), "middle_east");
  assert.equal(homeArea(groups, areas, { country: "FR" }), null);
  assert.equal(homeArea(groups, areas, {}), null);
  // A country an area names but no community in it holds is no area of theirs here.
  assert.equal(homeArea(groups.slice(0, 2), areas, { country: "AE" }), null);
});

test("homeArea is the area nearest the city, whatever country the request names", () => {
  assert.equal(homeArea(groups, areas, { here: inToronto, country: "US" }), "canada");
  assert.equal(
    homeArea(groups, areas, { here: inToronto, own: "dubai", country: "US" }),
    "middle_east",
  );
  // Communities with no coordinates are near nothing, so the country decides.
  const unplaced = [{ area: "middle_east", rows: [nowhere] }];
  assert.equal(homeArea(unplaced, areas, { here: inToronto, country: "SA" }), "middle_east");
  assert.equal(homeArea(unplaced, areas, { here: inToronto }), null);
});

test("countryNear takes the request's country first, a community near the city only without one", () => {
  // A city by a border keeps the reader's own country, as the app's phone region does.
  assert.equal(countryNear(all, inTucson, "CA"), "CA");
  assert.equal(countryNear(all, inTucson, ""), "US");
  assert.equal(countryNear(all, { latitude: 0, longitude: 0 }, ""), null);
  assert.equal(countryNear(all, null, ""), null);
});

test("the reader's own community leads its row, the rest keeping their order", () => {
  // Near Phoenix, Tucson and Phoenix lead by nearness; the reader's Los Angeles leads them all.
  const near = nearFirst([tucson, la, phoenix], { latitude: 33.45, longitude: -112.07 });
  assert.deepEqual(
    near.map((c) => c.id),
    ["phx", "tucson", "la"],
  );
  assert.deepEqual(
    ownFirst(near, "la").map((c) => c.id),
    ["la", "phx", "tucson"],
  );
  // A guest, or a reader without a community, or one whose community is elsewhere, moves nothing.
  assert.deepEqual(
    ownFirst(near, null).map((c) => c.id),
    ["phx", "tucson", "la"],
  );
  assert.deepEqual(
    ownFirst(near, "dubai").map((c) => c.id),
    ["phx", "tucson", "la"],
  );
});

test("home shows the reader's community first and visits other areas before repeating one", () => {
  assert.deepEqual(homePlaces(groups, areas, { own: "phx" }), [
    phoenix,
    toronto,
    dubai,
    la,
    nowhere,
    tucson,
  ]);
  assert.deepEqual(homePlaces(groups, areas, { here: inToronto })[0], toronto);
  assert.deepEqual(homePlaces(groups.slice(0, 1), areas, { here: inTucson }), [
    tucson,
    phoenix,
    la,
  ]);
  assert.deepEqual(homePlaces([], areas, {}), []);
});
