import assert from "node:assert/strict";
import { test } from "node:test";
import { longestMatch } from "./navigation.ts";
import { findDashboardPages, hasWork, isOverview, OVERVIEW, panelHref, toolById } from "./tools.ts";

test("the longest address wins, and a prefix of a word is not a match", () => {
  const all = [{ href: "/dashboard" }, { href: "/dashboard/ai" }, { href: "/dashboard/ai/runs" }];
  assert.equal(longestMatch(all, "/dashboard/ai/runs/7")?.href, "/dashboard/ai/runs");
  assert.equal(longestMatch(all, "/dashboard/ai/runs")?.href, "/dashboard/ai/runs");
  assert.equal(longestMatch(all, "/dashboard/ai/runsx")?.href, "/dashboard/ai");
  assert.equal(longestMatch(all, "/elsewhere"), undefined);
});

test("tool and section changes start a new panel; records and list views keep their panel", () => {
  const submissionAi = toolById("submissionai").href;
  assert.notEqual(panelHref(submissionAi), panelHref(toolById("external").href));
  assert.notEqual(panelHref(submissionAi), panelHref(toolById("profile-overview").href));
  assert.equal(panelHref(`${submissionAi}/sources/sample`), submissionAi);
  assert.equal(panelHref(`${submissionAi}/sources/sample/documents/sample`), submissionAi);
  assert.equal(panelHref(`${submissionAi}/indexing`), submissionAi);
  assert.equal(panelHref(`${submissionAi}/prompts`), submissionAi);

  const physical = toolById("physical").href;
  assert.equal(panelHref(`${physical}/contacts`), physical);
  assert.equal(panelHref(`${physical}/addresses`), physical);
});

test("a role above member has work, and the Overview is a panel of its own", () => {
  assert.equal(hasWork({ role: "developer" }), true);
  assert.equal(hasWork({ role: "contributor" }), true);
  assert.equal(hasWork({ role: "member" }), false);
  assert.ok(isOverview(`${OVERVIEW.href}/`));
  assert.ok(!isOverview(toolById("profile-overview").href));
  assert.notEqual(panelHref(`${OVERVIEW.href}/`), panelHref(toolById("profile-overview").href));
});

test("the dashboard finder matches section and page names in either order", () => {
  const access = { role: "developer" } as const;
  const found = findDashboardPages(access, "  SHELVES   library ");
  assert.deepEqual(
    found.map(({ page }) => page.href),
    [toolById("library-shelves").href],
  );
  assert.deepEqual(findDashboardPages(access, "  "), []);
  assert.deepEqual(findDashboardPages(access, "missing section"), []);
});

test("a community grant only shows the pages the member can open", () => {
  const role = "member";
  assert.deepEqual(findDashboardPages({ role }, "communities"), []);
  const found = findDashboardPages({ role, concerns: ["communities"] }, "communities");
  assert.deepEqual(
    found.map(({ page }) => page.id),
    ["physical"],
  );
  assert.deepEqual(findDashboardPages({ role: null }, "profile"), []);
});

test("the finder includes permitted overviews and puts exact names first", () => {
  const access = { role: "developer" } as const;
  assert.equal(findDashboardPages(access, "overview")[0]?.page.href, OVERVIEW.href);
  const people = findDashboardPages(access, "people")[0]?.page;
  assert.equal(people?.title, "People");
  assert.equal(findDashboardPages(access, "overview people")[0]?.page.href, people?.href);
  assert.deepEqual(
    findDashboardPages({ role: "member" }, "overview").filter((result) => !result.tab),
    [],
  );
});
