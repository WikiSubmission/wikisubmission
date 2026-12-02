import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { atLeast } from "@ws/db";
import { site } from "@ws/site";
import { dashboardGroupForTab, dashboardGroupsFor, TABS, TOOLS } from "./tools.ts";

// The registry says who opens what; these hold the routes to it, so a tool cannot be shown to a
// role its page lets in, or a page let in a role its tab hides from.

const app = new URL("../../app/", import.meta.url);
const folder = (href: string) => new URL(`.${href}/`, app);
const read = (dir: URL, name: string) =>
  existsSync(new URL(name, dir)) ? readFileSync(new URL(name, dir), "utf8") : "";

/** Every file under a folder whose name passes `keep`, with its path from the app folder. */
function files(dir: URL, keep: (name: string) => boolean): Array<{ path: string; source: string }> {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return files(new URL(`${entry.name}/`, dir), keep);
    if (!keep(entry.name)) return [];
    const url = new URL(entry.name, dir);
    return [{ path: url.pathname.slice(app.pathname.length), source: readFileSync(url, "utf8") }];
  });
}

const pages = (dir: URL) => files(dir, (name) => name === "page.tsx");

test("every tool in the dashboard has a route that gates on its own entry", () => {
  for (const tool of TOOLS) {
    const dir = folder(tool.href);
    assert.ok(existsSync(new URL("page.tsx", dir)), `${tool.id}: no page at ${tool.href}`);
    const gate = `requireTool("${tool.id}"`;
    const own = read(dir, "layout.tsx").includes(gate);
    assert.ok(own || read(dir, "page.tsx").includes(gate), `${tool.href} never calls ${gate})`);
    // Without a gating layout, every page beneath the tool gates itself. A root tool's folder is
    // its section's, whose other tools gate their own pages.
    if (!own && !("root" in tool))
      for (const page of pages(dir))
        assert.ok(page.source.includes(gate), `${page.path} never calls ${gate})`);
  }
});

test("a tool sits under its tab, opens no wider than it, and saves no wider than it opens", () => {
  for (const tool of TOOLS) {
    const tab = TABS.find((t) => t.id === tool.tab);
    assert.ok(tab, `${tool.id}: its tab ${tool.tab} is not in the registry`);
    // The section's own tool lives at the section's address; every other beneath it.
    assert.ok(
      "root" in tool ? tool.href === tab.href : tool.href.startsWith(`${tab.href}/`),
      `${tool.id} is not under its tab`,
    );
    assert.ok(atLeast(tool.minimum, tab.minimum), `${tool.id} opens below the ${tab.id} tab`);
    if ("changes" in tool)
      assert.ok(atLeast(tool.changes, tool.minimum), `${tool.id} saves below the role it opens`);
  }
});

test("every tab is in the dashboard and has a page that gates it", () => {
  for (const tab of TABS) {
    assert.ok(tab.href.startsWith(`${site.dashboard}/`), `${tab.id} is elsewhere`);
    const dir = folder(tab.href);
    const gate = `requireTab("${tab.id}"`;
    assert.ok(
      read(dir, "layout.tsx").includes(gate) || read(dir, "page.tsx").includes(gate),
      `${tab.href} never calls ${gate})`,
    );
  }
});

test("the work groups hold every dashboard tab once", () => {
  const grouped = dashboardGroupsFor({ role: "board" }).flatMap((group) => group.tabs);
  assert.equal(grouped.length, TABS.length);
  assert.equal(new Set(grouped.map((tab) => tab.id)).size, TABS.length);
  for (const tab of TABS) assert.ok(dashboardGroupForTab(tab));
});

test("each dashboard area has a useful first section", () => {
  const overviews = dashboardGroupsFor({ role: "board" }).map((group) => [
    group.id,
    group.tabs[0]?.id,
  ]);
  assert.deepEqual(overviews, [
    ["people", "members"],
    ["content", "library"],
    ["operations", "ai"],
    ["playground", "artwork"],
    ["account", "profile"],
  ]);
});

test("the two notification sections have distinct navigation names", () => {
  const member = TABS.find((tab) => tab.id === "member-notifications");
  const delivery = TABS.find((tab) => tab.id === "notifications");
  assert.ok(member && delivery);
  assert.notEqual(member.title, delivery.title);
});

test("every dashboard page gates, or draws nothing and leaves the base to its layout", () => {
  const gates = ["requireTool(", "requireTab(", "requireViewer("];
  for (const page of pages(folder(site.dashboard))) {
    const gated = gates.some((g) => page.source.includes(g));
    assert.ok(gated || /return null;\s*\}\s*$/.test(page.source), `${page.path} has no gate`);
  }
});

// A path written out by hand goes stale when an address moves, and revalidating an address that
// no longer exists refreshes nothing, silently (`${site.dashboard}/developer/ai` did, 2026-10-06).
test("every revalidated dashboard path is read from the registry", () => {
  const code = files(folder(site.dashboard), (name) => /(?<!\.test)\.tsx?$/.test(name));
  const registry = /^(site\.dashboard$|toolById\(|tabById\()/;
  let calls = 0;
  for (const file of code)
    for (const call of file.source.matchAll(/revalidatePath\(\s*([^,)]*)/g)) {
      calls++;
      const path = (call[1] ?? "").trim();
      assert.ok(registry.test(path), `${file.path} revalidates ${path}, not a registry address`);
    }
  assert.ok(calls > 0, "found no revalidatePath call, so the walk is reading the wrong folder");
});
