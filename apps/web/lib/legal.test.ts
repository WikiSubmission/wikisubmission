import assert from "node:assert/strict";
import { test } from "node:test";
import { isLive, site, siteGroups } from "@ws/site";
import { LEGAL_INDEX, legalGroup, legalTrail } from "./legal.ts";

test("a legal page's trail opens on the index, named as the site map names the group", () => {
  const label = siteGroups.find((g) => g.id === "legal")?.label;
  assert.deepEqual(legalTrail("Bylaws", "/bylaws"), [
    [label, LEGAL_INDEX],
    ["Bylaws", "/bylaws"],
  ]);
});

/** The Nonprofit pages with an address of their own, each drawing the section bar in its layout. */
const OWN: string[] = [
  site.donate,
  site.contactPage,
  site.transparency,
  site.bylaws,
  site.listings,
  site.brand,
];

test("Nonprofit links live under /legal or are one of its own pages", () => {
  // A link out of the site (the status page) is not one of its pages.
  for (const link of legalGroup.links.filter((l) => isLive(l) && !l.external))
    assert.ok(
      OWN.includes(link.href) || link.href.startsWith("/legal/"),
      `${link.href} is outside /legal`,
    );
});
