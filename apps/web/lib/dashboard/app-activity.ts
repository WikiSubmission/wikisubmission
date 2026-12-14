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
      detail: `${count(row.signed_out)} signed out, ${count(row.signed_in)} signed in, ${count(row.returning_installs)} returning`,
      tone: value ? "accent" : "quiet",
    };
  });
  return { bars, today: daily.at(-1), week: totals.get("7"), month: totals.get("30") };
}
