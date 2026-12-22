// What Music's pages share with the browser and its tests: what a typed line plainly says, where a
// track stands in a word, its words among its score's parts, and the values said in the Line.

import { formatRef, inSura, isRange, parseVerseKey } from "@ws/quran";

/** The most lines sent at once, a track each. */
export const MOST_LINES = 20;
/** Takes recorded of a new track, so there are two to choose between. */
export const FIRST_TAKES = 2;

export interface Section {
  name: string;
  seconds: number;
  sound: string[];
  words: string[];
  verses: string[];
}
export interface Score {
  idea: string;
  key: string;
  tempo: number;
  sections: Section[];
}

export interface Passage {
  from: string;
  to: string;
  /** As a person reads it: "12:4-20". */
  shown: string;
}

/** Verses as they are typed, "12:4-20", or what is wrong with them. */
export function passageIn(typed: string): Passage | { error: string } {
  const key = parseVerseKey(typed.replace(/\s+/gu, "").replace(/^sura/iu, ""));
  if (!key) return { error: "Verses such as 12:4-20." };
  if (!inSura(key)) return { error: `${typed.trim()} is not in the Quran.` };
  const [first, last] = isRange(key) ? [key.from, key.to] : [key.verse, key.verse];
  return {
    from: `${key.chapter}:${first}`,
    to: `${key.chapter}:${last}`,
    shown: formatRef(key),
  };
}

/** A stored passage as one reference: "12:4-20". */
export const passageOf = (from: string, to: string | null) =>
  !to || to === from ? from : `${from}-${to.split(":")[1] ?? ""}`;

const VERSES = /(?<![\d:])\d{1,3}:\d{1,3}(?:\s*-\s*\d{1,3})?(?![\d:])/u;
const PLAIN =
  /\b(instrumental|without (?:any )?(?:words|vocals|singing)|no (?:words|vocals|singing)|not sung)\b/iu;
const SUNG = /\b(sung|sing|singing|song|lyrics|vocals)\b/iu;

/** What one line plainly says of a track. Whatever it does not is left for SubmissionAI to read. */
export interface Said {
  said: string;
  title: string;
  sound: string | null;
  passage: Passage | null;
  sung: boolean | null;
}

/** A working title until the line is read: its first words, without its verses or what it is like. */
function titleIn(line: string, passage: Passage | null): string {
  const words = line
    .replace(VERSES, "")
    .replace(/[,.]?\s*\b(like|in the style of|inspired by)\b.*$/iu, "")
    .replace(/^\s*(?:an?|the)?\s*(?:song|track|beat|piece)\s+(?:about|for|of|on)\s+/iu, "")
    .replace(/["\u201c\u201d]/gu, "")
    .replace(/^[\s,.:;-]+/u, "")
    .split(/[,:;.]/u)[0]
    ?.trim()
    .split(/\s+/u)
    .slice(0, 8)
    .join(" ")
    // Cut short, it never ends on a word that leads to the next.
    .replace(/(?:\s+(?:an?|the|for|of|on|in|to|and|or|with|from|by|at|before|after))+$/iu, "")
    .slice(0, 200);
  if (words) return `${words[0]?.toUpperCase()}${words.slice(1)}`;
  return passage ? `Sura ${passage.shown}` : line.trim().slice(0, 200);
}

/**
 * The lines typed, a track each: the verses, the sound by its own name, and whether it is sung
 * where the words say so. What cannot be read is said by its line.
 */
export function saidIn(
  text: string,
  sounds: ReadonlyArray<{ id: string; name: string }>,
): { lines: Said[]; error: string | null } {
  const typed = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (typed.length > MOST_LINES)
    return { lines: [], error: `At most ${MOST_LINES} tracks at a time.` };
  const lines: Said[] = [];
  for (const said of typed) {
    if (said.length > 2000) return { lines: [], error: "A line is at most 2,000 characters." };
    const verses = VERSES.exec(said)?.[0];
    const passage = verses ? passageIn(verses) : null;
    if (passage && "error" in passage) return { lines: [], error: passage.error };
    const low = said.toLowerCase();
    lines.push({
      said,
      title: titleIn(said, passage),
      sound: sounds.find((s) => low.includes(s.name.toLowerCase()))?.id ?? null,
      passage,
      sung: PLAIN.test(said) ? false : SUNG.test(said) ? true : null,
    });
  }
  return { lines, error: null };
}

/** What the Line heard, beneath it as it is typed: only what the words settle. */
export function heardAs(
  text: string,
  sounds: ReadonlyArray<{ id: string; name: string }>,
  chosen: string | null,
): string {
  const { lines, error } = saidIn(text, sounds);
  if (error) return error;
  const [first, ...more] = lines;
  if (!first) return "";
  const sound = sounds.find((s) => s.id === (chosen ?? (more.length ? null : first.sound)))?.name;
  if (more.length)
    return [`${lines.length} tracks`, sound, "two takes of each"].filter(Boolean).join(", ");
  const parts = [
    first.passage ? `Sura ${first.passage.shown}` : null,
    sound,
    first.sung === null ? null : first.sung ? "sung" : "without words",
    "two takes",
  ].filter((p): p is string => Boolean(p));
  const heard = parts.join(", ");
  return `${heard[0]?.toUpperCase()}${heard.slice(1)}`;
}

/** A track told to go by another name, in the Line on its page: "Call it Before Dawn". */
export const renamedIn = (line: string): string | null =>
  /^\s*(?:call it|rename(?: it)?(?: to)?|title:?)\s+["']?(.+?)["']?\s*$/iu.exec(line)?.[1] ?? null;

/* Jobs */

export interface Job {
  kind: string;
  status: string;
  detail?: string;
  created_at: string;
}
export const isLive = (job: { status: string }) =>
  job.status === "queued" || job.status === "running";
export const isRunning = (job: { status: string }) => job.status === "running";

/** How long something may wait, with nothing running, before a page says why it might. */
const PATIENCE = 2 * 60_000;
/** Whether what was asked has stood untouched for so long that the studio is likely not running. */
export const isStalled = (jobs: readonly Job[], running: number, now: number) =>
  running === 0 &&
  jobs.some((j) => j.status === "queued" && now - Date.parse(j.created_at) > PATIENCE);

/** The studio's limits and what the month has used, as `music_studio_state` answers. */
export interface Month {
  minutes: number;
  covers: number;
  dollars: number;
  used: { seconds: number; covers: number; dollars: number };
}
export function monthOf(raw: unknown): Month {
  const r = (raw ?? {}) as Record<string, unknown>;
  const n = (key: string) => Number(r[key]) || 0;
  return {
    minutes: n("monthly_minutes"),
    covers: n("monthly_covers"),
    dollars: n("monthly_dollars"),
    used: { seconds: n("seconds"), covers: n("covers"), dollars: n("dollars") },
  };
}

/**
 * What is being made of a track's music, in a few words, or null where nothing is asked for. What
 * is asked for and not begun is said to wait, never to be under way.
 */
export function makingOf(jobs: readonly Job[], month: Month): string | null {
  const live = jobs.filter((j) => isLive(j) && j.kind !== "cover");
  const first = live.find((j) => j.status === "running") ?? live.at(-1);
  if (!first) return null;
  // A job past the month's limit is kept, not refused, and starts with the next month.
  if (first.status === "queued") {
    const recording = first.kind === "take" || first.kind === "mend";
    if (recording && month.used.seconds >= month.minutes * 60) return "Waits for next month";
    if (!recording && month.used.dollars >= month.dollars) return "Waits for next month";
  }
  const act = first.kind === "read" || first.kind === "score" ? "written" : "recorded";
  return first.status === "running" ? `Being ${act}` : `Waiting to be ${act}`;
}

/** How the latest of a track's music failed, where nothing has been asked since. */
export function failedOf(jobs: readonly Job[]): Job | null {
  const latest = jobs
    .filter((j) => j.kind !== "cover" && j.status !== "cancelled")
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  return latest?.status === "failed" ? latest : null;
}

/* What a track still needs before listeners hear it */

export interface Standing {
  studio: boolean;
  heard: boolean;
  artists: number;
  rights: string | null;
  note: string;
  takes: number;
}
export type Gap = "recording" | "by" | "why" | "note";

/** The first thing missing, in the order a person gives them. */
export function gapOf(t: Standing): Gap | null {
  if (t.studio ? t.takes === 0 : !t.heard) return "recording";
  if (t.artists === 0) return "by";
  if (!t.rights) return "why";
  if ((t.rights === "permission" || t.rights === "licensed") && !t.note.trim()) return "note";
  return null;
}

/** Where a track not yet live stands, in the few words of its tile: what a person does next. */
export function standingOf(t: Standing, jobs: readonly Job[], month: Month): string {
  const making = makingOf(jobs, month);
  if (making) return making;
  if (failedOf(jobs) && t.takes === 0) return "Not made";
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
      if (!t.studio) return "Ready to make live";
      return t.takes === 1 ? "Listen, then make it live" : `Choose from ${t.takes} takes`;
  }
}

/* Words */

const sungParts = (score: Score) => score.sections.filter((s) => s.words.length);

/** A score's words as they are read: a line each, a blank one between parts. */
export const wordsOf = (score: Score | null) =>
  score
    ? sungParts(score)
        .map((s) => s.words.join("\n"))
        .join("\n\n")
    : "";

/**
 * A score singing the words a person changed, or null where they no longer fall into its parts and
 * only the lyrics listeners read can take them.
 */
export function singing(score: Score, words: string): Score | null {
  const blocks = words
    .trim()
    .split(/\n\s*\n/u)
    .map((b) =>
      b
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean),
    )
    .filter((b) => b.length);
  if (
    blocks.length !== sungParts(score).length ||
    blocks.some((b) => b.length > 29 || b.some((l) => l.length > 200))
  )
    return null;
  let at = 0;
  return {
    ...score,
    sections: score.sections.map((s) =>
      s.words.length ? { ...s, words: blocks[at++] as string[] } : s,
    ),
  };
}

/* Values said in the Line */

/** Several styles said at once, "oud, ney and hand drums". */
export const stylesIn = (typed: string) =>
  typed
    .split(/\s*[,;\n]\s*(?:and\s+)?/u)
    .map((s) => s.trim())
    .filter(Boolean);

const PACES: Record<string, [number, number]> = {
  slow: [50, 72],
  walking: [72, 96],
  quick: [96, 128],
  fast: [128, 164],
};
/** A tempo said as a pace or a range of beats, "slow" or "60 to 80"; null where it is neither. */
export function tempoIn(typed: string): { low: number; high: number } | null {
  const pace = PACES[typed.trim().toLowerCase()];
  if (pace) return { low: pace[0], high: pace[1] };
  const m = /^\D*(\d{2,3})(?:\D+(\d{2,3}))?\D*$/u.exec(typed);
  if (!m) return null;
  const low = Number(m[1]);
  const high = Number(m[2] ?? m[1]);
  return low >= 30 && high <= 220 && low <= high ? { low, high } : null;
}

/** A length said as "3:30", "210" seconds or "4 minutes", from 10 seconds to 10 minutes. */
export function secondsIn(typed: string): number | null {
  const v = typed.trim().toLowerCase();
  const clock = /^(\d{1,2}):([0-5]\d)$/u.exec(v);
  const minutes = /^(\d{1,2}(?:\.\d+)?)\s*(?:m|min|minutes?)$/u.exec(v);
  const plain = /^(\d{1,3})\s*(?:s|sec|seconds?)?$/u.exec(v);
  const total = clock
    ? Number(clock[1]) * 60 + Number(clock[2])
    : minutes
      ? Math.round(Number(minutes[1]) * 60)
      : plain
        ? Number(plain[1])
        : 0;
  return total >= 10 && total <= 600 ? total : null;
}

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

/** A whole amount said with its unit or without: "250 minutes", "$20", "1,200". */
export function amountIn(typed: string): number | null {
  const m = /^\D*(\d[\d,]*(?:\.\d+)?)\D*$/u.exec(typed);
  return m ? Number((m[1] as string).replaceAll(",", "")) : null;
}
