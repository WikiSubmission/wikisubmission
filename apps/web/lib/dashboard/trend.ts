import type { Bar } from "@ws/ui";
import { count, plural } from "../format.ts";

/** Running totals across the displayed period, with an earlier balance where one is known. */
export function runningTrend(bars: Bar[], baseline = 0, accounts = false): Bar[] {
  let sum = baseline;
  return bars.map((bar) => {
    sum += bar.value;
    return {
      ...bar,
      value: sum,
      text: accounts ? plural(sum, "account", "accounts") : count(sum),
      detail: `${bar.text} that day`,
    };
  });
}
