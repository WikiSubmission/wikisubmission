import { linkHostable, linkKindFor } from "../../../../lib/library/files.ts";

// What a file, a link or a typed answer already says of a work, so nobody is asked for it again.

const spaced = (words: string) => words.replace(/_+/g, " ").replace(/\s+/g, " ").trim();

/** A file's name as a title: without its extension or the underscores that stood for spaces. */
export const titleFromFile = (name: string) =>
  spaced(name.replace(/\.[a-z0-9]{1,5}$/i, "")).slice(0, 500) || "Untitled";

/** A link's own words as a title: the last of its path, or the site where that says nothing. */
export function titleFromLink(url: string) {
  const at = new URL(url);
  const site = at.hostname.replace(/^www\./, "");
  if (linkKindFor(url)) return `Recording at ${site}`;
  let last = at.pathname.split("/").filter(Boolean).at(-1) ?? "";
  try {
    last = decodeURIComponent(last);
  } catch {
    // Not encoded as an address is: read as it stands.
  }
  const words = spaced(last.replace(/\.[a-z0-9]{1,5}$/i, "").replace(/-+/g, " "));
  return /\p{L}{3}/u.test(words) ? `${words[0]?.toUpperCase()}${words.slice(1)}` : site;
}

/** What a link is as a source: a recording or a file where its address says so, else a page. */
export function linkSource(url: string) {
  const kind = linkKindFor(url) ?? linkHostable(url)?.kind ?? "original";
  const label = { video: "Video", audio: "Audio", pdf: "PDF" }[kind as string];
  return { kind, label: label ?? "Original source", url };
}

const MONTHS =
  "january february march april may june july august september october november december";

/** The month a name or its first letters say, from 1, or 0. */
const monthOf = (name: string) =>
  name.length < 3 ? 0 : MONTHS.split(" ").findIndex((m) => m.startsWith(name.toLowerCase())) + 1;

/**
 * A date as a person types it, as the day it is stored under: "October 5, 1973", "5 October 1973",
 * "1973-10-05", "October 1973" or "1973", the first of what is not said. Null for anything else,
 * a run of figures with slashes among it, since readers differ on which is the month.
 */
export function dayFrom(typed: string): string | null {
  const said = typed.trim().replace(/,/g, " ").replace(/\s+/g, " ");
  const iso = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/.exec(said);
  const us = /^(\p{L}+)\.? (?:(\d{1,2})(?:st|nd|rd|th)? )?(\d{4})$/u.exec(said);
  const eu = /^(\d{1,2})(?:st|nd|rd|th)? (\p{L}+)\.? (\d{4})$/u.exec(said);
  const [year, month, day] = iso
    ? [iso[1], Number(iso[2] ?? 1), Number(iso[3] ?? 1)]
    : us
      ? [us[3], monthOf(us[1] ?? ""), Number(us[2] ?? 1)]
      : eu
        ? [eu[3], monthOf(eu[2] ?? ""), Number(eu[1])]
        : [undefined, 0, 0];
  if (!year) return null;
  const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const at = new Date(`${date}T00:00:00Z`);
  // A day its month does not have rolls into the next one, and so is not that day.
  return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(date) ? date : null;
}

const READ_LIMIT = 50 * 1024 * 1024;

/** Whether a kept file may have words the service can read: never a recording, or one too large. */
export const readable = (file: { kind: string; size_bytes?: number | null }) =>
  ["pdf", "text", "transcript"].includes(file.kind) && (file.size_bytes ?? 0) <= READ_LIMIT;
