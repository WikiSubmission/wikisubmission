/*
 * How a primitive writes a value it is handed, apart from React so a test can run it: the letters
 * the letter an avatar stands on.
 */

/** The first letter of the name, in capitals, or a question mark for no name. */
export function initial(name: string) {
  const first = [...name.trim()][0];
  return (first ?? "?").toUpperCase();
}

/** A count as a badge shows it: exact to 99, then "99+". */

/** A length as a player shows it: 3:07, 1:02:09; nothing for none. */
export function clock(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0)
    return "";
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${rest}` : `${m}:${rest}`;
}

/**
 * How long ago, short, as a notification says it: now, 5m ago, 2h ago, 3d ago, then the day
 * (Oct 3). The app's notices say it the same way (`NoticesStore.ago`).
 */
export function shortAgo(iso: string, now: number = Date.now()): string {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return "";
  const seconds = Math.max(0, (now - then) / 1000);
  if (seconds < 60) return "now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604_800) return `${Math.floor(seconds / 86_400)}d ago`;
  return new Date(then).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
