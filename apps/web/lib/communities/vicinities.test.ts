import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { PublicCommunity, Vicinity } from "./index.ts";
import {
  listedPlaces,
  recentlyListed,
  VICINITY_ID,
  vicinityId,
  vicinityMembers,
  vicinityWhere,
} from "./vicinities.ts";

const place = (id: string, vicinity = "") => ({ id, vicinity }) as PublicCommunity;
const GTA: Vicinity = {
  id: "greater-toronto",
  title: "Greater Toronto",
  position: 1,
  image_url: "",
};
const shape = (rows: PublicCommunity[], vicinities: Vicinity[] = [GTA]) =>
  listedPlaces(rows, vicinities).map((p) =>
    p.kind === "community" ? p.community.id : `${p.vicinity.id}:${p.members.map((m) => m.id)}`,
  );

describe("communities read together under a vicinity", () => {
  test("recent listings rank distinct places by creation date and leave the directory in order", () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({
      ...place(String(i), i === 0 || i === 9 ? GTA.id : ""),
      created_at: new Date(i * 1000).toISOString(),
      updated_at: new Date((10 - i) * 1000).toISOString(),
    }));
    const recent = recentlyListed(rows, [GTA]);
    assert.deepEqual(
      recent.map((p) => (p.kind === "community" ? p.community.id : p.members.map((m) => m.id))),
      [["9", "0"], "8", "7", "6", "5", "4", "3", "2"],
    );
    assert.equal(rows[0]?.id, "0");
  });

  test("those naming one vicinity are one entry, where the first of them stood", () => {
    assert.deepEqual(
      shape([place("dallas"), place("toronto", GTA.id), place("ny"), place("vaughan", GTA.id)]),
      ["dallas", "greater-toronto:toronto,vaughan", "ny"],
    );
  });

  test("one community alone in its vicinity is still met by the vicinity, with no page of one", () => {
    assert.deepEqual(shape([place("toronto", GTA.id), place("ny")]), [
      "greater-toronto:toronto",
      "ny",
    ]);
    assert.deepEqual(vicinityMembers(GTA.id, [place("toronto", GTA.id)]), []);
  });

  test("a vicinity no row names leaves its communities apart", () => {
    assert.deepEqual(shape([place("la", "gone-away"), place("oc", "gone-away")]), ["la", "oc"]);
  });

  test("a vicinity's id is two words or more, joined by hyphens", () => {
    for (const id of ["greater-toronto", "greater-los-angeles"]) assert.ok(VICINITY_ID.test(id));
    for (const id of ["toronto", "la", "online", "areas", "Greater-Toronto", "-x", "x-"])
      assert.ok(!VICINITY_ID.test(id), id);
  });

  test("an id is minted from the name, always with a hyphen, clear of those taken", () => {
    assert.equal(vicinityId("Greater Toronto"), "greater-toronto");
    assert.equal(vicinityId("  Île-de-France  "), "ile-de-france");
    assert.equal(vicinityId("Cascadia"), "cascadia-area");
    assert.equal(vicinityId("905 Region"), "near-905-region");
    assert.equal(vicinityId("Greater Toronto", ["greater-toronto"]), "greater-toronto-2");
    assert.equal(vicinityId("!!!"), "near-area");
    for (const title of ["Greater Toronto", "Cascadia", "905 Region", "!!!", "x".repeat(80)])
      assert.ok(VICINITY_ID.test(vicinityId(title)) && vicinityId(title).length <= 40, title);
  });
});

describe("vicinityWhere", () => {
  const at = (locality: string, region: string, country = "US") =>
    ({ name: locality, locality, region, country }) as PublicCommunity;
  test("one place says its state by its code", () => {
    assert.equal(vicinityWhere([at("Salt Lake City", "Utah")]), "Salt Lake City, UT");
  });
  test("places in one state share it", () => {
    assert.equal(
      vicinityWhere([at("Los Angeles", "California"), at("Orange County", "California")]),
      "Los Angeles and Orange County, CA",
    );
  });
  test("places across states each carry their own", () => {
    assert.equal(
      vicinityWhere([at("Toronto", "Ontario", "CA"), at("Buffalo", "New York")]),
      "Toronto, ON and Buffalo, NY",
    );
  });
  test("a state with no code is said in full, and a city that is its state says it once", () => {
    assert.equal(
      vicinityWhere([at("Sharjah", "Sharjah", "AE"), at("Dubai", "Dubai", "AE")]),
      "Sharjah and Dubai",
    );
    assert.equal(vicinityWhere([at("Bristol", "England", "GB")]), "Bristol, England");
  });
});
