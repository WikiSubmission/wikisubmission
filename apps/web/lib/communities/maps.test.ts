import assert from "node:assert/strict";
import { test } from "node:test";
import { appleMapsUrl, googleMapsUrl } from "./maps.ts";

test("a place with coordinates opens in both maps, the place id carried to Google", () => {
  const p = { name: "Los Angeles", latitude: 34.05, longitude: -118.24, placeId: "ChIJ1" };
  assert.equal(appleMapsUrl(p), "https://maps.apple.com/?ll=34.05%2C-118.24&q=Los+Angeles");
  assert.equal(
    googleMapsUrl(p),
    "https://www.google.com/maps/search/?api=1&query=34.05%2C-118.24&query_place_id=ChIJ1",
  );
});

test("a place without coordinates opens nowhere", () => {
  const p = { name: "Nowhere", latitude: null, longitude: null };
  assert.equal(appleMapsUrl(p), null);
  assert.equal(googleMapsUrl(p), null);
});
