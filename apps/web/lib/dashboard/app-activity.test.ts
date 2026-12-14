import assert from "node:assert/strict";
import { test } from "node:test";
import { type AppActivity, appActivity } from "./app-activity.ts";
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
