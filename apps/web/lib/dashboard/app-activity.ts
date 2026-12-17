import type { Returns } from "@ws/db";
import type { Bar } from "@ws/ui";
import { count, dayOf, plural } from "../format.ts";
import { APP_PLATFORMS } from "./app-versions.ts";

export type AppActivity = Returns<"app_activity">;
export const APP_ACTIVITY_LABEL = "Active installs by day";
export const APP_VIEWS = ["all", ...APP_PLATFORMS] as const;
export const PLATFORMS = { all: "Both apps", ios: "iOS", android: "Android" } as const;

/** Only add across platforms. Each period already excludes repeat opens within it. */
export function appActivity(rows: AppActivity, platform: keyof typeof PLATFORMS = "all") {
  const totals = new Map<string, AppActivity[number]>();
  for (const row of rows) {
    if (platform !== "all" && row.platform !== platform) continue;
    const key = row.days === 1 ? row.day : String(row.days);
    const total = totals.get(key);
    if (!total) totals.set(key, { ...row, platform });
    else {
      total.signed_out += row.signed_out;
      total.signed_in += row.signed_in;
      total.returning_installs += row.returning_installs;
    }
  }
  const daily = Array.from(totals.values()).filter((row) => row.days === 1);
  const bars = daily.map((row): Bar => {
    const value = row.signed_out + row.signed_in;
    return {
      key: row.day,
      label: dayOf(row.day),
      value,
      text: plural(value, "active install", "active installs"),
      detail: `${count(row.signed_out)} guest, ${count(row.signed_in)} signed in, ${count(row.returning_installs)} returning`,
      tone: value ? "accent" : "quiet",
    };
  });
  return { bars, daily, today: daily.at(-1), week: totals.get("7"), month: totals.get("30") };
}

export type AppActions = Returns<"app_action_days">;
export const AUDIENCES = { all: "Everyone", signed_out: "Guests", signed_in: "Signed in" } as const;
export type Audience = keyof typeof AUDIENCES;
export const ACTIVITIES = { reading: "Reading", search: "Search", listening: "Listening" } as const;
type DailyCount = Pick<AppActions[number], "day" | "signed_in" | "signed_out">;

export function signInSplit(day: DailyCount) {
  return `${plural(day.signed_in, "member", "members")}, ${plural(day.signed_out, "guest", "guests")}`;
}

export function dailyInstalls(daily: DailyCount[], audience: Audience) {
  const rows: Record<string, Record<string, string>> = {};
  const bars = daily.map((day): Bar => {
    const total = day.signed_out + day.signed_in;
    const value = audience === "all" ? total : day[audience];
    rows[day.day] = {
      Guests: count(day.signed_out),
      "Signed in": count(day.signed_in),
      Total: count(total),
    };
    return {
      key: day.day,
      label: dayOf(day.day),
      value,
      text: plural(value, "install", "installs"),
      detail:
        audience === "all"
          ? signInSplit(day)
          : audience === "signed_in"
            ? "Signed-in installs"
            : "Guest installs",
      tone: value ? "accent" : "quiet",
    };
  });
  return { bars, rows };
}

export function actionDays(
  rows: AppActions,
  activity: keyof typeof ACTIVITIES,
  platform: keyof typeof PLATFORMS,
) {
  const days = new Map<string, DailyCount>();
  for (const row of rows) {
    if (row.activity !== activity || (platform !== "all" && row.platform !== platform)) continue;
    const day = days.get(row.day) ?? { day: row.day, signed_out: 0, signed_in: 0 };
    day.signed_out += row.signed_out;
    day.signed_in += row.signed_in;
    days.set(row.day, day);
  }
  return Array.from(days.values());
}
