import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type Area,
  areaFlag,
  areaFromSlug,
  areaHref,
  areaIsCountry,
  areaOf,
  areaOrder,
  areaSlug,
  areaTitle,
  shownAreas,
} from "./areas.ts";

/** A few areas as the rows hold them, out of order, as a read might return them. */
const areas: Area[] = [
  { id: "europe", title: "Europe", position: 6, countries: ["FR", "DE"] },
  { id: "united_states", title: "United States", position: 1, countries: ["US", "PR"] },
  { id: "canada", title: "Canada", position: 2, countries: ["CA"] },
  { id: "united_kingdom", title: "United Kingdom", position: 3, countries: ["GB"] },
];

test("a country falls in its region, whatever the case of its code", () => {
  assert.equal(areaOf("US", areas), "united_states");
  assert.equal(areaOf("ca", areas), "canada");
  assert.equal(areaOf("GB", areas), "united_kingdom");
  assert.equal(areaOf("fr", areas), "europe");
  assert.equal(areaOf("ZZ", areas), "");
});

test("the areas follow their position, and the places in none come last", () => {
  assert.deepEqual(areaOrder(areas), ["united_states", "canada", "united_kingdom", "europe", ""]);
  assert.equal(areaTitle("europe", areas), "Europe");
  assert.equal(areaTitle("united-states", areas), "United States");
  assert.equal(areaTitle("", areas), "Elsewhere");
  assert.equal(areaTitle("atlantis", areas), "Elsewhere");
});

test("a region's address names it again, hyphens and all", () => {
  assert.equal(areaHref("united_states"), "/communities/areas/united-states");
  assert.equal(areaFromSlug("united-kingdom", areas), "united_kingdom");
  assert.equal(areaFromSlug(areaSlug(""), areas), "");
  assert.equal(areaFromSlug("atlantis", areas), null);
});

test("an area of one country, or titled for one it holds, is that country's; Europe is no one's", () => {
  assert.equal(areaIsCountry("united_states", areas), true);
  assert.equal(areaIsCountry("canada", areas), true);
  const turkey: Area = { id: "turkey", title: "Turkey", position: 4, countries: ["TR"] };
  assert.equal(areaIsCountry("turkey", [turkey]), true);
  assert.equal(areaIsCountry("europe", areas), false);
  assert.equal(areaIsCountry("", areas), false);
});

const place = (name: string, country: string, region = "") => ({
  name,
  locality: name,
  region,
  country,
});

test("an area's flag stands beside its title where it is one country's own", () => {
  const states = [place("Tucson", "US", "Arizona"), place("San Juan", "PR")];
  assert.equal(
    areaFlag({ area: "united_states", title: "United States", rows: states, country: true }),
    "US",
  );
  assert.equal(
    areaFlag({ area: "turkey", title: "Türkiye", rows: [place("Konya", "TR")], country: true }),
    "TR",
  );
  const europe = [place("Stockholm", "SE"), place("London", "GB")];
  assert.equal(areaFlag({ area: "europe", title: "Europe", rows: europe, country: false }), null);
});

test("the sheet of every community shows the area chosen, or all, narrowed by the words typed", () => {
  const listed = [
    {
      area: "united_states",
      title: "United States",
      rows: [place("Tucson", "US", "Arizona"), place("Dallas", "US", "Texas")],
      country: true,
    },
    { area: "canada", title: "Canada", rows: [place("Toronto", "CA", "Ontario")], country: true },
  ];
  assert.deepEqual(
    shownAreas(listed, null, []).map((a) => a.area),
    ["united_states", "canada"],
  );
  assert.deepEqual(
    shownAreas(listed, "canada", []).map((a) => a.area),
    ["canada"],
  );
  const found = shownAreas(listed, null, ["texas"]);
  assert.deepEqual(
    found.map((a) => a.area),
    ["united_states"],
  );
  assert.deepEqual(
    found[0]?.rows.map((c) => c.name),
    ["Dallas"],
  );
  assert.deepEqual(shownAreas(listed, "canada", ["texas"]), []);
});
