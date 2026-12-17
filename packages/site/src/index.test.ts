import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  barItems,
  calls,
  isLive,
  liveGroups,
  navGroups,
  type SiteLink,
  site,
  siteGroups,
  socials,
} from "./index.ts";

const groupLinks = siteGroups.flatMap((g) => [...g.links, ...(g.rows ?? [])]);
const allLinks: SiteLink[] = [...groupLinks, ...calls];
const hrefs = [
  ...allLinks.map((l) => l.href),
  ...socials.map((s) => s.href),
  site.source,
  site.repository,
  site.artwork,
  site.url,
  site.signIn,
  site.dashboard,
  site.terms,
  site.privacy,
  site.discord,
  site.donate,
  site.appStore,
  site.playStore,
];

describe("isLive", () => {
  test("a link is live only when it says so", () => {
    assert.equal(isLive({ label: "A", href: "/a", status: "live" }), true);
    assert.equal(isLive({ label: "A", href: "/a", status: "planned" }), false);
  });
});

describe("liveGroups", () => {
  test("holds live links alone, and no group with nothing live", () => {
    for (const g of liveGroups) {
      assert.ok(g.links.every(isLive), `${g.id} lists a planned link`);
      assert.ok(g.links.length > 0 || g.bar, `${g.id} has nothing to show`);
      if (g.bar) assert.ok(isLive(g.bar), `${g.id}'s bar link is planned`);
    }
  });
});

describe("a group's description", () => {
  test("names nothing a reader cannot open: one live link among several describes its group", () => {
    for (const g of siteGroups) {
      const main = g.links.filter((l) => !l.row);
      const live = main.filter(isLive);
      if (live.length === 1 && main.length > 1 && live[0]?.description)
        assert.equal(g.description, live[0].description, g.id);
      assert.ok(g.description.length > 0, g.id);
    }
  });
});

describe("navGroups", () => {
  test("leaves out the groups the footer lists alone", () => {
    assert.ok(navGroups.every((g) => !g.footerOnly));
    assert.deepEqual(
      liveGroups.filter((g) => !navGroups.includes(g)).map((g) => g.id),
      ["developers", "policies"],
    );
  });
});

describe("barItems", () => {
  test("has one entry for each of the navbar's groups, in their order", () => {
    assert.deepEqual(
      barItems.map((i) => i.id),
      navGroups.map((g) => g.id),
    );
  });

  test("an entry lands on its bar link, else its own page, else its first link", () => {
    for (const item of barItems) {
      const group = navGroups.find((g) => g.id === item.id);
      assert.equal(item.href, group?.bar?.href ?? group?.home ?? group?.links[0]?.href, item.id);
      assert.equal(item.label, group?.bar?.label ?? group?.label, item.id);
    }
  });

  test("an entry's panel holds live links alone, and at least one", () => {
    for (const item of barItems) {
      assert.ok(item.links.length > 0, `${item.id} has an empty panel`);
      assert.ok(item.links.every(isLive), `${item.id} lists a planned link`);
    }
  });

  test("an entry's rows are live: its group's, its row links, then those of a group that is part of it", () => {
    for (const item of barItems)
      assert.ok(item.rows.every(isLive), `${item.id} lists a planned row`);
    assert.deepEqual(
      barItems.find((i) => i.id === "scripture")?.rows.map((l) => l.href),
      ["/topics", site.chat, site.apps],
    );
    for (const item of barItems)
      assert.ok(!item.links.some((l) => l.row), `${item.id} shows a row as a tile`);
    assert.ok(barItems.find((i) => i.id === "legal")?.rows.some((l) => l.href === site.privacy));
  });

  test("an entry stands for the address it lands on and every one it lists", () => {
    for (const item of barItems)
      for (const href of [
        item.href,
        ...(navGroups.find((g) => g.id === item.id)?.links ?? []).map((l) => l.href),
      ])
        assert.ok(item.within.includes(href), `${item.id} does not stand for ${href}`);
  });

  test("an entry stands for the pages of a group that is part of it", () => {
    for (const part of liveGroups.filter((g) => g.partOf)) {
      const item = barItems.find((i) => i.id === part.partOf);
      assert.ok(item, `${part.id} is part of ${part.partOf}, which the bar lacks`);
      for (const link of part.links)
        assert.ok(item.within.includes(link.href), `${item.id} does not stand for ${link.href}`);
    }
    assert.ok(barItems.find((i) => i.id === "legal")?.within.includes(site.privacy));
  });
});

describe("the site map", () => {
  test("a group's home is a site path of its own, not one of its links, and no other group's", () => {
    const homes = siteGroups.flatMap((g) => (g.home ? [g.home] : []));
    assert.equal(new Set(homes).size, homes.length);
    for (const g of siteGroups) {
      if (!g.home) continue;
      assert.match(g.home, /^\/[a-z-]+$/, g.home);
      assert.ok(!g.links.some((l) => l.href === g.home), `${g.home} is also a link of ${g.id}`);
    }
  });

  test("every href is a site path or an https address", () => {
    for (const href of hrefs) assert.match(href, /^(\/|https:\/\/)/, href);
  });

  test("a base address takes a path after it", () => {
    for (const base of [site.source, site.repository, site.artwork, site.url])
      assert.doesNotMatch(base, /\/$/, base);
  });

  test("an external link points off the site and an internal one onto it", () => {
    for (const link of allLinks) {
      if (link.external) assert.match(link.href, /^https:\/\//, link.label);
      else assert.match(link.href, /^\//, link.label);
    }
  });

  test("no planned link has a live twin at the same address", () => {
    const live = new Set(allLinks.filter(isLive).map((l) => l.href));
    for (const link of allLinks.filter((l) => !isLive(l)))
      assert.equal(live.has(link.href), false, `${link.label} is planned and live at once`);
  });

  test("group ids are unique and every group has links", () => {
    const ids = siteGroups.map((g) => g.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const g of siteGroups) assert.ok(g.links.length > 0, g.id);
  });

  test("every link and social has a label", () => {
    for (const l of allLinks) assert.ok(l.label.trim(), l.href);
    for (const s of socials) assert.ok(s.label.trim(), s.id);
    assert.equal(new Set(socials.map((s) => s.id)).size, socials.length);
  });
});
