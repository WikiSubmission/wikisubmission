/*
 * Time as words, for what is not a timestamp on screen. A timestamp is `When` in local-time.tsx,
 * in the reader's own zone (the dashboard read UTC before); these are how long ago,
 * how long something took, and a day folded into words a page does not draw as a time.
 */

/**
 * How long ago, for a record on a shelf: "5 minutes ago", "yesterday", "3 weeks ago". Its page
 * gives the exact time. Read when the page is drawn, which a dashboard page is on every visit.
 */
export const agoWords = (iso: string | null | undefined, now = Date.now()) => {
  if (!iso) return "never";
  const seconds = (new Date(iso).getTime() - now) / 1000;
  const rtf = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" });
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["week", 604_800],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  for (const [unit, size] of units)
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  return "just now";
};

/** A date without its clock, in UTC, for a day folded into words (a picture's label). */
export const day = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" })
    : "unknown";

/** How long something took, in the shortest honest unit. */
export const lasted = (from: string | null | undefined, to: string | null | undefined) => {
  if (!from || !to) return null;
  const ms = new Date(to).getTime() - new Date(from).getTime();
  if (!Number.isFinite(ms) || ms < 0) return null;
  return ms < 1000
    ? `${ms}ms`
    : ms < 60_000
      ? `${Math.round(ms / 1000)}s`
      : `${Math.round(ms / 60_000)}m`;
};

/**
 * How long ago, as a tile says it: the number alone for the numeral and the unit for the note
 * ("17" and "hours"), "0" and "minutes" within the minute; null without a time.
 */
export const agoParts = (
  iso: string | null | undefined,
  now = Date.now(),
): { value: string; unit: string } | null => {
  if (!iso) return null;
  const seconds = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  const steps: Array<[number, string, string]> = [
    [31_536_000, "year", "years"],
    [2_592_000, "month", "months"],
    [604_800, "week", "weeks"],
    [86_400, "day", "days"],
    [3_600, "hour", "hours"],
    [60, "minute", "minutes"],
  ];
  for (const [size, one, many] of steps)
    if (seconds >= size) {
      const n = Math.floor(seconds / size);
      return { value: String(n), unit: n === 1 ? one : many };
    }
  return { value: "0", unit: "minutes" };
};
