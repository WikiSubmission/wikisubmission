import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { calls, isLive, site, siteGroups } from "@ws/site";
import { appLinks, claimedByApp } from "@ws/site/app-links";
import { REDIRECTS } from "../lib/redirects.ts";

// The navbar, the footer and the landing page draw every live link from the site map, so a link
// marked live before its route is built would ship as a dead link. Each must have a route here.

const app = new URL("./", import.meta.url);

/** Whether a folder answers its own address: a page or a route in it, or in a group within it. */
const answers = (dir: URL): boolean =>
  existsSync(dir) &&
  (["page.tsx", "route.ts", "route.tsx"].some((f) => existsSync(new URL(f, dir))) ||
    readdirSync(dir, { withFileTypes: true }).some(
      (e) => e.isDirectory() && /^\(.+\)$/.test(e.name) && answers(new URL(`${e.name}/`, dir)),
    ));
const built = (path: string) => answers(new URL(`.${path === "/" ? "" : path}/`, app));

test("every live link in the site map leads to a route the app builds", () => {
  const links = [...siteGroups.flatMap((g) => [...g.links, ...(g.rows ?? [])]), ...calls].filter(
    (link) => isLive(link) && !link.external,
  );
  assert.ok(links.length > 0, "the site map has no live internal links");
  for (const link of links) {
    const path = link.href.split(/[?#]/)[0] ?? link.href;
    assert.ok(built(path), `${link.label} (${link.href}) has no page or route under apps/web/app`);
  }
});

test("every group's home is a page the app builds", () => {
  for (const g of siteGroups)
    if (g.home)
      assert.ok(built(g.home), `${g.label}'s home (${g.home}) has no page under apps/web/app`);
});

test("the account links lead to routes the app builds", () => {
  for (const path of [site.signIn, site.dashboard, site.bookmarks, site.history])
    assert.ok(built(path), `${path} has no page or route under apps/web/app`);
});

// A path with its dynamic segments filled, as a link names it: each segment is a folder of that
// name, else a dynamic one (`[id]`), else a catch-all (`[...file]`) that takes the rest.
const serves = (path: string): boolean => {
  const parts = (path.split(/[?#]/)[0] ?? path).split("/").filter(Boolean);
  const walk = (dir: URL, i: number): boolean => {
    const has = (name: string) => existsSync(new URL(`${name}/`, dir));
    if (i === parts.length) return answers(dir);
    const part = parts[i] ?? "";
    if (has(part) && walk(new URL(`${part}/`, dir), i + 1)) return true;
    const folders = readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory());
    for (const { name } of folders) {
      if (/^\[\.\.\./.test(name)) {
        if (walk(new URL(`${name}/`, dir), parts.length)) return true;
      } else if (/^\[.+\]$/.test(name) && walk(new URL(`${name}/`, dir), i + 1)) return true;
    }
    return false;
  };
  return walk(app, 0);
};

/** Where a path the site has moved lands: its redirect's destination, a segment carried over. */
const moved = (path: string): string => {
  for (const r of REDIRECTS) {
    if (r.has || !r.destination.startsWith("/")) continue;
    const at = new RegExp(`^${r.source.replace(/:\w+$/, "([^/]+)")}$`).exec(path);
    if (at) return r.destination.replace(/:\w+$/, at[1] ?? "");
  }
  return path;
};

test("every path in the app's link contract lands on a page the site builds", () => {
  assert.equal(moved("/quran/topics/a-topic"), "/topics/a-topic");
  for (const path of [...appLinks.opens, ...appLinks.site])
    assert.ok(serves(moved(path)), `${path} has no page or route under apps/web/app`);
});

test("the association claims for the app exactly the paths it opens", () => {
  for (const path of appLinks.opens) assert.ok(claimedByApp(path), `${path} is not claimed`);
  for (const path of appLinks.site) assert.ok(!claimedByApp(path), `${path} is claimed`);
});

test("every redirect within the site lands on a page it builds", () => {
  const local = REDIRECTS.filter((r) => r.destination.startsWith("/"));
  assert.ok(local.length > 0, "no redirect stays on the site");
  for (const r of local)
    assert.ok(serves(r.destination), `${r.source} sends to ${r.destination}, which has no page`);
});
