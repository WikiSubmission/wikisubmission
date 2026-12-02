/**
 * A count as the site writes it, grouped in thousands ("6,236"), with nothing read as zero. One
 * formatter, so every table and fact on the dashboard reads the same.
 */
export const count = (value: number | null | undefined) => (value ?? 0).toLocaleString("en-US");

/** A count with its noun, one or many: "1 verse", "6,236 verses". */
export const plural = (n: number, one: string, many: string) =>
  `${count(n)} ${n === 1 ? one : many}`;

/**
 * A day as its month and day, from YYYY-MM-DD, in UTC: "Oct 11", the year only when not this one
 * ("Mar 1, 1988"), as a timestamp's day reads in a table.
 */
export const dayOf = (date: string, now = Date.now()) => {
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(d.getUTCFullYear() === new Date(now).getUTCFullYear() ? {} : { year: "numeric" }),
    timeZone: "UTC",
  });
};

/** A day in words, from YYYY-MM-DD, in UTC: "May 1, 2024", as a page or a fact gives a date. */
export const longDay = (date: string) =>
  new Date(`${date.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

/**
 * How long ago a moment in history was, as a row says it, in the reader's own day (the app's
 * `RelativeTime`): "Just now" within the minute, "2m ago" within the hour, "1h ago" within the
 * day, "Yesterday", then the day ("Nov 8", with its year past this one).
 */
export const agoShort = (iso: string, now = Date.now()) => {
  const at = new Date(iso);
  const seconds = Math.max(0, (now - at.getTime()) / 1000);
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  const today = new Date(now);
  if (at.toDateString() === today.toDateString()) return `${Math.floor(seconds / 3600)}h ago`;
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (at.toDateString() === yesterday.toDateString()) return "Yesterday";
  return at.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(at.getFullYear() === today.getFullYear() ? {} : { year: "numeric" }),
  });
};

/**
 * A moment as a time of day, with whatever else `options` asks for (a day, a zone), its minutes left
 * out on the hour: "12 PM", "Nov 14, 6 PM", "1:30 PM". As compact as a time can be said; the app's
 * `Clock.time` says it alike.
 */
export function timeOfDay(at: Date, options: Intl.DateTimeFormatOptions = {}): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    ...options,
  }).formatToParts(at);
  const minute = parts.findIndex((p) => p.type === "minute");
  // The minutes and the colon before them, only where the clock names its half of the day.
  const onHour =
    minute > 0 && parts[minute]?.value === "00" && parts.some((p) => p.type === "dayPeriod");
  return (
    parts
      .filter((_, i) => !onHour || (i !== minute && i !== minute - 1))
      .map((p) => p.value)
      .join("")
      // As `format` sets it: parts keep the narrow space before AM and PM that it sets as a space.
      .replace(/\u202f/g, " ")
  );
}
