// What Music's pages share with the browser and its tests: how a cover being drawn stands, what a
// track still needs, and the values said on its page.

/* Covers being drawn */

export interface Job {
  status: string;
  created_at: string;
}
export const isLive = (job: Pick<Job, "status">) =>
  job.status === "queued" || job.status === "running";

/** How long something may wait, with nothing running, before a page says why it might. */
const PATIENCE = 2 * 60_000;
/** Whether what was asked has stood untouched for so long that the service is likely not running. */
export const isStalled = (jobs: readonly Job[], running: number, now: number) =>
  running === 0 &&
  jobs.some((j) => j.status === "queued" && now - Date.parse(j.created_at) > PATIENCE);

/* What a track still needs before listeners hear it */

export interface Standing {
  heard: boolean;
  artists: number;
  rights: string | null;
  note: string;
}
export type Gap = "recording" | "by" | "why" | "note";

/** The first thing missing, in the order a person gives them. */
export function gapOf(t: Standing): Gap | null {
  if (!t.heard) return "recording";
  if (t.artists === 0) return "by";
  if (!t.rights) return "why";
  if ((t.rights === "permission" || t.rights === "licensed") && !t.note.trim()) return "note";
  return null;
}

/** Where a track not yet live stands, in the few words of its tile: what a person does next. */
export function standingOf(t: Standing): string {
  switch (gapOf(t)) {
    case "recording":
      return "No recording yet";
    case "by":
      return "Who is it by?";
    case "why":
      return "Why may we share it?";
    case "note":
      return "Who gave permission?";
    default:
      return "Ready to make live";
  }
}

/* Values */

/** A day said as a person writes it, "May 1, 2024" or "2024-05-01", as the date stored. */
export function dayIn(typed: string): string | null {
  const v = typed.trim();
  if (/^\d{4}-\d{2}-\d{2}$/u.test(v)) {
    const day = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(v) ? v : null;
  }
  // A year is asked for, since a browser would otherwise pick one of its own.
  if (!/\b(19|20)\d{2}\b/u.test(v) || !/[a-z]|\//iu.test(v)) return null;
  const day = new Date(`${v} UTC`);
  return Number.isNaN(day.getTime()) ? null : day.toISOString().slice(0, 10);
}
