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

/** Daily series are contiguous UTC dates, including today. */
export function trendPeriods(bars: Bar[], fullHistory: boolean) {
  const periods = [7, 14, 30, 90]
    .filter((days) => days <= bars.length)
    .map((days) => ({ label: `${days}d`, days }));
  const year = bars.at(-1)?.key.slice(0, 4);
  if (fullHistory && year && bars[0] && bars[0].key <= `${year}-01-01`) {
    const first = bars.findIndex((b) => b.key.startsWith(year));
    periods.push({ label: "YTD", days: bars.length - first });
  }
  if (bars.length && (fullHistory || periods.at(-1)?.days !== bars.length)) {
    periods.push({ label: fullHistory ? "All time" : `${bars.length}d`, days: bars.length });
  }
  return periods;
}

export function trendSeries(bars: Bar[], days: number, total: boolean, accounts: boolean) {
  const visible = bars.slice(-days);
  if (!total) return visible;
  const balance = accounts
    ? bars.slice(0, bars.length - visible.length).reduce((sum, b) => sum + b.value, 0)
    : 0;
  return runningTrend(visible, balance, accounts);
}
