import assert from "node:assert/strict";
import { test } from "node:test";
import { type AppActivity, actionDays, appActivity, dailyInstalls } from "./app-activity.ts";
import { dashboardGroupsFor, opens, toolById } from "./tools.ts";

const rows: AppActivity = [
  {
    day: "2026-12-10",
    days: 1,
    platform: "ios",
    signed_out: 3,
    signed_in: 1,
    returning_installs: 0,
  },
  {
    day: "2026-12-11",
    days: 1,
    platform: "android",
    signed_out: 2,
    signed_in: 1,
    returning_installs: 1,
  },
  {
    day: "2026-12-11",
    days: 1,
    platform: "ios",
    signed_out: 0,
    signed_in: 3,
    returning_installs: 3,
  },
  {
    day: "2026-12-11",
    days: 7,
    platform: "ios",
    signed_out: 3,
    signed_in: 1,
    returning_installs: 0,
  },
  {
    day: "2026-12-11",
    days: 7,
    platform: "android",
    signed_out: 2,
    signed_in: 1,
    returning_installs: 1,
  },
];

test("a repeat stays in each day's count but counts once in the week's total", () => {
  const both = appActivity(rows);
  assert.deepEqual(
    both.bars.map((day) => day.value),
    [4, 6],
  );
  assert.equal(both.today?.signed_out, 2);
  assert.equal(both.today?.returning_installs, 4);
  assert.equal(both.week?.signed_in, 2);
  assert.equal(both.week?.signed_out, 5);
  assert.equal(appActivity(rows, "android").bars.length, 1);
  assert.equal(appActivity(rows, "ios").today?.signed_in, 3);
  assert.equal(appActivity([]).today, undefined);
});

test("app activity appears under People only for developers and above", () => {
  const tool = toolById("app-activity");
  for (const role of ["member", "contributor", "developer", "admin", "board"] as const) {
    const visible = dashboardGroupsFor({ role })
      .find((group) => group.id === "people")
      ?.tabs.some((tab) => tab.id === tool.tab);
    assert.equal(visible ?? false, opens({ role }, tool));
    assert.equal(opens({ role }, tool), ["developer", "admin", "board"].includes(role));
  }
});

test("daily actions stay separate by activity, platform and status", () => {
  const rows = [
    { day: "2026-12-16", platform: "ios", activity: "reading", signed_in: 2, signed_out: 1 },
    { day: "2026-12-16", platform: "android", activity: "reading", signed_in: 3, signed_out: 4 },
    { day: "2026-12-16", platform: "android", activity: "search", signed_in: 1, signed_out: 7 },
    { day: "2026-12-17", platform: "android", activity: "reading", signed_in: 0, signed_out: 0 },
  ];
  const days = actionDays(rows, "reading", "all");
  assert.deepEqual(
    dailyInstalls(days, "all").bars.map((b) => b.value),
    [10, 0],
  );
  assert.equal(dailyInstalls(days, "signed_in").bars[0]?.value, 5);
  assert.equal(
    dailyInstalls(actionDays(rows, "reading", "android"), "signed_out").bars[0]?.value,
    4,
  );
  assert.equal(dailyInstalls(actionDays(rows, "search", "all"), "signed_out").bars[0]?.value, 7);
  assert.deepEqual(actionDays(rows, "listening", "all"), []);
});

test("the chart describes its selected audience while the table retains the split", () => {
  const days = [{ day: "2026-12-17", signed_in: 4, signed_out: 0 }];
  const guests = dailyInstalls(days, "signed_out");
  assert.equal(guests.bars[0]?.value, 0);
  assert.equal(guests.bars[0]?.detail, "Guest installs");
  assert.equal(guests.rows["2026-12-17"]?.Total, "4");
  assert.equal(dailyInstalls(days, "signed_in").bars[0]?.detail, "Signed-in installs");
  assert.equal(dailyInstalls([], "all").bars.length, 0);
});
