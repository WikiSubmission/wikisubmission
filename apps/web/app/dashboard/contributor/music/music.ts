// What Music's pages share with the browser and its tests: what a typed line plainly says, where a
// track stands in a word, its words among its score's parts, and the values said in the Line.

import { formatRef, inSura, isRange, parseVerseKey } from "@ws/quran";

/** Where takes and samples are kept, private to the team. */
export const TAKES_BUCKET = "music-takes";
/** The most lines sent at once, a track each. */
export const MOST_LINES = 20;
/** What a track is made with, as a person sets it before it is made and before it is made again. */
export interface Settings {
  /** Empty, it is named for them. */
  title: string;
  sung: boolean;
  /** Which of its sound's voices sings it; empty, the one used least. */
  voice: string;
  /** Which of its sound's kept samples it follows; null, the one used least. */
  sample: string | null;
  /** What is sung, word for word; empty, the words are written for them. */
  words: string;
  /** How long it runs; null leaves it to the piece itself. */
  seconds: number | null;
  takes: number;
}
/** Where a new track starts: as long as it needs, and two takes, so there are two to choose between. */
export const FRESH: Settings = {
  title: "",
  sung: true,
  voice: "",
  sample: null,
  words: "",
  seconds: null,
  takes: 2,
};

/** What a voice is called: "Low baritone" of "Low baritone: weathered, close"; null where it has no name. */
export const voiceName = (voice: string) => /^([^:]{1,30}):/u.exec(voice)?.[1]?.trim() || null;
/** The same among its sound's others, where one without a name goes by its place. */
export const voiceAt = (voice: string, index: number) => voiceName(voice) ?? `Voice ${index + 1}`;

/** Samples, the newest first, each with a name that stays its own whatever is let go. */
export function namedSamples<T extends { added: boolean }>(
  samples: readonly T[],
): Array<T & { name: string }> {
  return samples.map((s, i) => {
    const n = samples.slice(i).filter((k) => k.added === s.added).length;
    const name = s.added ? (n === 1 ? "Our recording" : `Our recording ${n}`) : `Sample ${n}`;
    return { ...s, name };
  });
}

const LENGTHS = [60, 120, 180, 300];
/** The lengths offered, with the one that stands among them where it is another. */
export const lengthsWith = (seconds: number | null) =>
  [...new Set([...LENGTHS, ...(seconds === null ? [] : [seconds])])]
    .sort((a, b) => a - b)
    .map((value) => ({
      value,
      label:
        value % 60
          ? `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`
          : String(value / 60),
    }));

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
const SUNG = /\b(sung|sing|singing|song|lyrics|vocals?|chant(?:s|ed|ing)?|choir)\b/iu;

/** What one line plainly says of a track. Whatever it does not is left for SubmissionAI to read. */
export interface Said {
  said: string;
  title: string;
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
 * The lines typed, a track each: the verses, and whether it is sung where the words say so. What
 * cannot be read is said by its line. A sound is only ever pressed, so a line that happens to hold
 * the name of one stays the line it is.
 */
export function saidIn(text: string): { lines: Said[]; error: string | null } {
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
    lines.push({
      said,
      title: titleIn(said, passage),
      passage,
      sung: PLAIN.test(said) ? false : SUNG.test(said) ? true : null,
    });
  }
  return { lines, error: null };
}

/** What the Line heard, beneath it as it is typed: only what the words settle. */
export function heardAs(text: string): string {
  const { lines, error } = saidIn(text);
  if (error) return error;
  const [first, ...more] = lines;
  if (!first) return "";
  if (more.length) return `${lines.length} tracks`;
  return first.passage ? `Sura ${first.passage.shown}` : "";
}

/** A track told to go by another name, in the Line on its page: "Call it Before Dawn". */
export const renamedIn = (line: string): string | null =>
  /^\s*(?:call it|rename(?: it)?(?: to)?|title:?)\s+["']?(.+?)["']?\s*$/iu.exec(line)?.[1] ?? null;

/** What a track is made in when no sound is chosen: the line typed, and nothing beside it. */
export const FREESTYLE = "Freestyle";

/* Jobs */

export interface Job {
  kind: string;
  status: string;
  detail?: string;
  created_at: string;
  started_at?: string | null;
  finished_at?: string | null;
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

/** What the month has used, and its limit on Claude's writing, as `music_studio_state` answers. */
export interface Month {
  /** The most dollars of writing; music and covers are bounded by ElevenLabs' own plan. */
  dollars: number;
  used: { seconds: number; covers: number; dollars: number };
}
export function monthOf(raw: unknown): Month {
  const r = (raw ?? {}) as Record<string, unknown>;
  const n = (key: string) => Number(r[key]) || 0;
  return {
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
  const played = ["take", "mend", "sample", "voice", "hear"].includes(first.kind);
  // Writing past the month's limit is kept, not refused, and starts with the next month.
  if (first.status === "queued" && !played && month.used.dollars >= month.dollars)
    return "Waits for next month";
  const act = first.kind === "hear" ? "heard" : played ? "made" : "written";
  return first.status === "running" ? `Being ${act}` : `Waiting to be ${act}`;
}

/** How long each kind of job usually runs, in seconds, for the pace of its bar. */
const USUAL: Record<string, number> = {
  read: 8,
  score: 25,
  take: 25,
  mend: 35,
  hear: 40,
  sound: 15,
  sample: 15,
};
/** The jobs that ask for the ones after them. */
const LEADS = ["read", "score", "hear", "sound"];

/**
 * The steps of what is being made of a track's music or a sound, or null where nothing is. A job asks for the
 * ones after it as it ends, in one transaction, so those before are found by that moment.
 */
export function stagesOf(jobs: readonly Job[]): {
  title: string | null;
  since: string | null;
  stages: Array<{
    label: string;
    state: "done" | "now" | "next";
    since: string | null;
    usual: number;
  }>;
} | null {
  const music = jobs.filter((j) => j.kind !== "cover" && j.status !== "cancelled");
  const live = music.filter(isLive);
  const first =
    live.find((j) => j.status === "running") ??
    [...live].sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
  if (!first) return null;
  const chain: Job[] = [first];
  for (let head: Job | undefined = first; head; ) {
    const before: Job | undefined = music.find(
      (j) => !chain.includes(j) && LEADS.includes(j.kind) && j.finished_at === head?.created_at,
    );
    if (before) chain.unshift(before);
    head = before;
  }
  const beside = music.filter((j) => j.kind === first.kind && j.created_at === first.created_at);
  const step = (kind: string, label: string) => {
    const job = chain.find((j) => j.kind === kind);
    return {
      label,
      state: !job ? ("next" as const) : job === first ? ("now" as const) : ("done" as const),
      since: job === first ? (first.started_at ?? null) : null,
      usual: USUAL[kind] ?? 30,
    };
  };
  const has = (kind: string) => chain.some((j) => j.kind === kind);
  const ofSound = ["hear", "sound", "sample"].includes(first.kind);
  const stages =
    first.kind === "mend"
      ? [step("mend", "Part")]
      : ofSound
        ? [
            ...(has("hear") ? [step("hear", "Listening")] : []),
            ...(has("hear") || has("sound") ? [step("sound", "Sound")] : []),
            step("sample", "Samples"),
          ]
        : [
            ...(has("read") ? [step("read", "Idea")] : []),
            ...(has("read") || has("score") ? [step("score", "Music")] : []),
            step("take", "Takes"),
          ];
  const titles: Record<string, string> = {
    read: "Reading your idea",
    score: "Writing the music",
    mend: "Making that part again",
    hear: "Listening to your recording",
    sound: "Writing the sound",
    sample: beside.length > 1 ? `Making ${beside.length} samples` : "Making a sample",
    take: beside.length > 1 ? `Making ${beside.length} takes` : "Making the take",
  };
  const running = first.status === "running";
  return {
    title: running ? (titles[first.kind] ?? null) : null,
    since: running ? (chain[0]?.started_at ?? null) : null,
    // Nothing under way has a bar that fills.
    stages: running
      ? stages
      : stages.map((s) => (s.state === "now" ? { ...s, state: "next" as const } : s)),
  };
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

/**
 * Several styles said at once: a line each, where one may hold a comma of its own, or else on one
 * line, "oud, ney and hand drums".
 */
export const stylesIn = (typed: string) =>
  typed
    .split(typed.trim().includes("\n") ? /\s*\n\s*/u : /\s*[,;]\s*(?:and\s+)?/u)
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
