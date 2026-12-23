// What Music's pages share with the browser and its tests: what a typed line plainly says, where a
// track stands in a word, its words among its score's parts, and the values said in the Line.

import {
  changedParts,
  followedBy,
  isAgain,
  type Kept,
  keptOf,
  LEAST_SECONDS,
  playedAlike,
  singsAlike,
  type Voice,
} from "@ws/db/contract";
import { formatRef, inSura, isRange, parseVerseKey } from "@ws/quran";

/** Where takes and samples are kept, private to the team. */
export const TAKES_BUCKET = "music-takes";
/** What a track is made with, as a person sets it before it is made and before it is made again. */
export interface Settings {
  /** Empty, it is named for them. */
  title: string;
  sung: boolean;
  /** Who sings it; null leaves it to the draft. */
  voice: Voice | null;
  /** The lyrics, sung word for word; empty, they are written for them. */
  words: string;
  /** How long it runs; null leaves it to the piece itself. */
  seconds: number | null;
}
/** Where a new track starts: an instrumental, as long as it needs. */
export const FRESH: Settings = {
  title: "",
  sung: false,
  voice: null,
  words: "",
  seconds: null,
};

/** Who sings, as a row of choices names it. */
export const VOICE_NAMES: Record<Voice, string> = { female: "Female", male: "Male", both: "Both" };
/** Who sings, within a sentence. */
export const sungBy = (voice: Voice | null | undefined) =>
  !voice ? "vocals" : voice === "both" ? "female and male voices" : `a ${voice} voice`;

const VOICE_OF = (who: string) =>
  new RegExp(
    `\\b${who}\\b[^.,;\\n]{0,24}\\b(?:voices?|vocals?|vocalists?|singers?|singing|sings?)\\b|\\b(?:sung|voiced) by (?:an? )?${who}\\b`,
    "iu",
  );
const HERS = VOICE_OF("(?:female|wom[ae]n(?:'s)?)");
const HIS = VOICE_OF("(?:male|m[ae]n(?:'s)?)");
const UNWANTED =
  /\b(?:not|no|without|never|instead of|rather than)\s+(?:an?\s+)?(?:fe)?(?:male|m[ae]n|wom[ae]n)\b[^.,;\n]*/giu;
/** Who a prompt plainly asks to sing it, or null where it does not say. */
export function voiceIn(text: string): Voice | null {
  const said = text.replace(UNWANTED, "");
  const [hers, his] = [
    HERS.test(said) || /\bduet\b/iu.test(said),
    HIS.test(said) || /\bduet\b/iu.test(said),
  ];
  return hers && his ? "both" : hers ? "female" : his ? "male" : null;
}

/** Whose work a sound follows, and which of it; none is all of it. */
export interface Follows {
  artist: string;
  work: string;
}
/** What a sound is called: whose work it follows, the one work first where it is one. */
export const soundName = ({ artist, work }: Follows) => (work ? `${work} by ${artist}` : artist);
/** What a sound is called among the others of its artist. */
export const variantName = ({ work }: Follows) => work || "Overall";

/** How far a sound's training is, in a few words: what waits to be heard, else what is kept. */
export function trainedBy(samples: ReadonlyArray<{ kept: boolean }>): string {
  const kept = samples.filter((s) => s.kept).length;
  const open = samples.length - kept;
  if (open) return `${open} to hear`;
  return kept ? `${kept} kept` : "No samples";
}

/** An artist as they are typed, with one work after a colon or a spaced dash where there is one. */
export function followsIn(typed: string): Follows {
  const [artist = "", ...work] = typed.trim().split(/\s*:\s+|\s+[-\u2013\u2014]\s+/u);
  return { artist: artist.trim(), work: work.join(": ").trim() };
}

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
  /** When it was asked to be recorded again as it is written. */
  again?: number;
  /** How much of its start stays as it was recorded when it is. */
  kept?: Kept;
  /** The place of the part whose recording it is held to, so that it is played like that one. */
  follows?: number;
}
export interface Score {
  idea: string;
  key: string;
  tempo: number;
  /** Who sings it; absent where no one does, and from scores written before it was said. */
  voice?: Voice;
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

/** What a prompt plainly says of its track. Whatever it does not is left for SubmissionAI to read. */
export interface Said {
  said: string;
  title: string;
  passage: Passage | null;
  sung: boolean | null;
  /** The lyrics, where they were given. */
  words: string;
}

const MARKED =
  /^(?:([\s\S]*?)[\s.,;:])??(?:(?:with|and|has|the|these|this|here|are|its|is)\s+)*lyrics\s*:\s*([\s\S]+)$/iu;

/**
 * A prompt that holds the lyrics themselves, parted from what it says about them: what follows
 * "Lyrics:", or, with nothing to mark them, several short lines. Null where it holds none.
 */
export function lyricsIn(text: string): { about: string; lyrics: string } | null {
  const marked = MARKED.exec(text.trim());
  if (marked)
    return {
      about: (marked[1] ?? "").trim(),
      lyrics: (marked[2] ?? "").trim().replace(/^["\u201c]([^"\u201c\u201d]*)["\u201d]$/u, "$1"),
    };
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const verse = lines.length > 3 && lines.every((l) => l.length <= 100);
  return verse ? { about: "", lyrics: text.trim() } : null;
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
 * One prompt, which is one track however many lines it runs to: its verses, whether it is sung where
 * the words say so, and the lyrics, given beside it or after "Lyrics:" within it. A sound is only ever
 * pressed, so a prompt that happens to name whose work one follows stays the prompt it is.
 */
export function saidIn(typed: string, lyrics = ""): Said | { error: string } {
  const within = lyrics.trim() || !/\blyrics\s*:/iu.test(typed) ? null : lyricsIn(typed);
  const words = within?.lyrics ?? lyrics.trim();
  const about = (within?.about ?? typed).trim();
  // Lyrics alone say what the track is, from their first line that is sung.
  const first = words.split("\n").find((l) => l.trim() && !/^\s*[[(]/u.test(l)) ?? words;
  const said = about || first.trim().slice(0, 200);
  if (!said) return { error: "Say what it should be." };
  if (said.length > 2000) return { error: "What it should be is at most 2,000 characters." };
  if (words.length > 4000) return { error: "The lyrics are at most 4,000 characters." };
  const verses = about ? VERSES.exec(about)?.[0] : undefined;
  const passage = verses ? passageIn(verses) : null;
  if (passage && "error" in passage) return passage;
  return {
    said,
    title: titleIn(said, passage),
    passage,
    sung: words ? true : PLAIN.test(said) ? false : SUNG.test(said) || voiceIn(said) ? true : null,
    words,
  };
}

/** What the Line heard, beneath it as it is typed: only what the words settle. */
export function heardAs(text: string): string {
  if (!text.trim()) return "";
  const said = saidIn(text);
  if ("error" in said) return said.error;
  return said.passage ? `Sura ${said.passage.shown}` : "";
}

const plain = (text: string) =>
  text
    .replace(/^\s*[[(][^\])]*[\])]\s*$/gmu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
/** Whether two lyrics are sung alike: their marks, capitals and verses apart say nothing. */
export const sungAlike = (a: string, b: string) => plain(a) === plain(b);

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
  const played = ["take", "sample", "hear"].includes(first.kind);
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
  hear: 40,
  sound: 15,
  sample: 15,
};
/** The jobs that ask for the ones after them. A score does not: a person reads it first. */
const LEADS = ["read", "hear", "sound"];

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
  const stages = ofSound
    ? [
        ...(has("hear") ? [step("hear", "Listening")] : []),
        ...(has("hear") || has("sound") ? [step("sound", "Preset")] : []),
        step("sample", "Samples"),
      ]
    : [
        ...(has("read") ? [step("read", "Idea")] : []),
        ...(has("read") || has("score") ? [step("score", "Draft")] : [step("take", "Takes")]),
      ];
  const titles: Record<string, string> = {
    read: "Reading your idea",
    score: "Writing the draft",
    hear: "Listening to your recording",
    sound: "Writing the preset",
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

/** The last thing asked of the studio but for covers, which are no news of the track. */
const latestOf = <J extends Job>(jobs: readonly J[]): J | undefined =>
  jobs
    .filter((j) => j.kind !== "cover" && j.status !== "cancelled")
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];

/** How the latest of a track's music failed, where nothing has been asked since. */
export function failedOf(jobs: readonly Job[]): Job | null {
  const latest = latestOf(jobs);
  return latest?.status === "failed" ? latest : null;
}

/** The last writing asked for, where it came back as it stood and so left no draft to show. */
export function unchangedOf<J extends Job>(jobs: readonly J[]): J | null {
  const latest = latestOf(jobs);
  return latest?.kind === "score" && latest.status === "done" && latest.detail ? latest : null;
}

/** How long a failure is news to someone who opens the page after it. */
const NEWS = 10 * 60_000;
/** Why a job failed, short enough for a toast, or null once it is no longer news. */
export function newsOf(job: Job, now: number): string | null {
  if (now - Date.parse(job.finished_at ?? job.created_at) > NEWS) return null;
  const why = job.detail?.trim() || "It was not made.";
  if (why.length <= 160) return why;
  const first = why
    .slice(0, 160)
    .match(/^.*?[.:](?=\s)/su)?.[0]
    .replace(/:$/u, ".");
  return first ?? `${why.slice(0, 159).trimEnd()}\u2026`;
}

/* What a track still needs before listeners hear it */

export interface Standing {
  studio: boolean;
  heard: boolean;
  artists: number;
  rights: string | null;
  note: string;
  takes: number;
  /** Whether a draft waits to be read before it is recorded. */
  draft?: boolean;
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
  if (t.draft) return "Read the draft";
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
 * A score singing the words a person changed, verse for verse, or line for line where only the breaks
 * between verses moved; null where they no longer fall into its parts and only the lyrics listeners
 * read can take them.
 */
export function singing(score: Score, words: string): Score | null {
  const parts = sungParts(score);
  let blocks = words
    .trim()
    .split(/\n\s*\n/u)
    .map((b) =>
      b
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean),
    )
    .filter((b) => b.length);
  const lines = blocks.flat();
  if (
    blocks.length !== parts.length &&
    lines.length === parts.reduce((all, s) => all + s.words.length, 0)
  ) {
    let from = 0;
    blocks = parts.map((s) => {
      const start = from;
      from += s.words.length;
      return lines.slice(start, from);
    });
  }
  if (
    blocks.length !== parts.length ||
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

/** Whether two scores ask for the same music, so that one recorded is the other recorded. */
export const sameMusic = (a: Score, b: Score) => changedParts(a, b)?.length === 0;

/** What of a part a person changes: its lyrics, what is heard in it, or how long it runs. */
export type Field = "words" | "sound" | "seconds";
export const isField = (v: unknown): v is Field =>
  v === "words" || v === "sound" || v === "seconds";

/** How short and how long a part may be recorded, and a whole track. */
const PART_SECONDS = [LEAST_SECONDS, 120] as const;
const MOST_SECONDS = 600;

/** A length as it is typed, "0:33", "33" or "33 seconds", in seconds; null where it is none. */
export function secondsIn(typed: string): number | null {
  const m = /^\s*(?:(\d{1,2}):)?(\d{1,3})\s*(?:s|secs?|seconds?)?\s*$/iu.exec(typed);
  return m ? Number(m[1] ?? 0) * 60 + Number(m[2]) : null;
}

/** A score with one part as long as it is asked to be, or why it cannot. */
function partTimed(score: Score, at: number, seconds: number | null): Score | { error: string } {
  const [least, most] = PART_SECONDS;
  if (seconds === null || seconds < least || seconds > most)
    return { error: `A part runs ${least} to ${most} seconds.` };
  const next = {
    ...score,
    sections: score.sections.map((s, i) => (i === at ? { ...s, seconds } : s)),
  };
  return next.sections.reduce((sum, s) => sum + s.seconds, 0) > MOST_SECONDS
    ? { error: "At most 10 minutes in all." }
    : next;
}

/**
 * How long a part would run at the pace it was sung before, where it has more lines now or fewer: at
 * the length it had, they are rushed or drawn out. Null where it fits as it is.
 */
export function fitOf(
  was: Pick<Section, "words" | "seconds"> | undefined,
  is: Pick<Section, "words" | "seconds">,
): number | null {
  if (!was?.words.length || !is.words.length || was.words.length === is.words.length) return null;
  const [least, most] = PART_SECONDS;
  const paced = Math.round((was.seconds / was.words.length) * is.words.length);
  const seconds = Math.min(most, Math.max(least, paced));
  return Math.abs(seconds - is.seconds) < 2 ? null : seconds;
}

/** A part of a score with one thing of it set by a person, or what is wrong with it. */
export function partSet(
  score: Score,
  at: number,
  field: Field,
  typed: string,
): Score | { error: string } {
  if (!score.sections[at]) return { error: "Gone since the page was drawn." };
  if (field === "seconds") return partTimed(score, at, secondsIn(typed));
  const lines = typed
    .split(field === "words" ? /\n/u : /[;\n]|\.(?=\s|$)/u)
    // Pasted as a list, as the whole score is copied, a line begins with a mark that is not its own.
    .map((l) => (field === "words" ? l : l.replace(/^\s*[-*\u2022]\s+/u, "")).trim())
    .filter(Boolean);
  if (field === "sound" && !lines.length) return { error: "Say what is heard in it." };
  const most = field === "words" ? 29 : 12;
  if (lines.length > most)
    return {
      error: field === "words" ? "A part sings at most 29 lines." : "At most 12 things in a part.",
    };
  if (lines.some((l) => l.length > 200)) return { error: "At most 200 characters each." };
  return {
    ...score,
    sections: score.sections.map((s, i) => (i === at ? { ...s, [field]: lines } : s)),
  };
}

/** A score with one part to be recorded again as it is written, for one sung or played wrong. */
export const partAgain = (score: Score, at: number, now: number): Score | null =>
  score.sections[at]
    ? {
        ...score,
        sections: score.sections.map((s, i) => {
          if (i !== at) return s;
          const { kept: _, ...whole } = s;
          return { ...whole, again: now };
        }),
      }
    : null;

/**
 * A score with one part recorded again from `seconds` into it, and what is before that kept as it was.
 * The line it is sung from is the one that stands about there until a person says which.
 */
export function partFrom(
  score: Score,
  take: Score,
  at: number,
  seconds: number,
  lines: number | null,
  now: number,
): Score | { error: string } {
  const [was, is] = [take.sections[at], score.sections[at]];
  if (!was || !is) return { error: "Gone since the page was drawn." };
  const sung = Math.round((was.words.length * seconds) / was.seconds);
  const kept = {
    seconds: Math.floor(seconds * 10) / 10,
    lines: lines ?? Math.max(0, Math.min(sung, is.words.length - 1)),
  };
  const next = { ...is, again: now, kept };
  if (!keptOf(was, next))
    return {
      error:
        was.words.slice(0, kept.lines).join() !== is.words.slice(0, kept.lines).join()
          ? "The lines before it were changed, so it has to be recorded whole."
          : `Leave at least ${LEAST_SECONDS} seconds of it to record.`,
    };
  return { ...score, sections: score.sections.map((s, i) => (i === at ? next : s)) };
}

/** Whether a part is recorded again only because it was asked for, with nothing in it changed. */
export const isAsWritten = (was: Section, is: Section) =>
  (isAgain(was, is) || was.follows !== is.follows) &&
  was.seconds === is.seconds &&
  playedAlike(was, is) &&
  singsAlike(was, is);

/**
 * A draft with the lyrics or the music of one part, or of every one, as the take has them; what else
 * was changed stays. Null where the two no longer share their parts. A part's length goes with its
 * music, and with its lyrics where its music is the take's already; put back, it is no longer asked
 * for again.
 */
export function putBack(
  draft: Score,
  take: Score,
  field: "words" | "sound",
  at: number | null,
): Score | null {
  if (!changedParts(take, draft) || (at !== null && !(Number.isInteger(at) && draft.sections[at])))
    return null;
  return {
    ...draft,
    sections: draft.sections.map((s, i) => {
      const was = take.sections[i];
      if (!was || (at !== null && i !== at)) return s;
      if (field === "sound") {
        const { again: _, kept: __, follows: ___, ...rest } = s;
        const again = was.again ? { again: was.again } : {};
        const follows = was.follows === undefined ? {} : { follows: was.follows };
        return { ...rest, ...again, ...follows, sound: was.sound, seconds: was.seconds };
      }
      return playedAlike(was, s) ? { ...was } : { ...s, words: was.words };
    }),
  };
}

/** A score with one part played like another as it is recorded, or by its own lines alone. */
export function partFollows(
  score: Score,
  at: number,
  other: number | null,
): Score | { error: string } {
  const part = score.sections[at];
  if (!part) return { error: "Gone since the page was drawn." };
  const { follows: _, ...own } = part;
  const next: Section = other === null ? own : { ...own, follows: other };
  if (other !== null && followedBy(next, at, score.sections.length) === null)
    return { error: "A part follows another part of the same track." };
  return { ...score, sections: score.sections.map((s, i) => (i === at ? next : s)) };
}

/** One change among a part's lines: what stands there now, from `at`, and what stood there before. */
export interface LineChange {
  at: number;
  is: string[];
  was: string[];
}

/** A line as it is compared: without the marks, capitals and labels that change nothing heard. */
const bare = (line: string) =>
  line
    .replace(/^\s*new:/iu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/**
 * The changes in a part's lyrics or directions that can be taken back one at a time. None where there
 * is one alone, or nothing left of what was there: putting the whole of it back does the same.
 */
export function linesChanged(was: readonly string[], is: readonly string[]): LineChange[] {
  const [a, b] = [was.map(bare), is.map(bare)];
  // How many lines the ends of the two still share, from each pair of places.
  const shared = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  );
  const left = (i: number, j: number) => shared[i]?.[j] ?? 0;
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      (shared[i] as number[])[j] =
        a[i] === b[j] ? left(i + 1, j + 1) + 1 : Math.max(left(i + 1, j), left(i, j + 1));
  if (!left(0, 0)) return [];
  const changes: LineChange[] = [];
  let [i, j] = [0, 0];
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    const [from, at] = [i, j];
    while ((i < a.length || j < b.length) && !(i < a.length && j < b.length && a[i] === b[j]))
      if (j >= b.length || (i < a.length && left(i + 1, j) >= left(i, j + 1))) i++;
      else j++;
    const [old, now] = [was.slice(from, i), is.slice(at, j)];
    // As many lines as there were are each the one before, changed.
    if (old.length === now.length)
      changes.push(...now.map((l, n) => ({ at: at + n, is: [l], was: [old[n] as string] })));
    else changes.push({ at, is: now, was: old });
  }
  return changes.length > 1 ? changes : [];
}

/** A part's lines with one change taken back. */
export const lineBack = (is: readonly string[], { at, is: now, was }: LineChange) => [
  ...is.slice(0, at),
  ...was,
  ...is.slice(at + now.length),
];

/** What a change replaced, put in or took out. */
export const lineSaid = ({ is, was }: LineChange) => {
  const quoted = (lines: string[]) => `\u201c${lines.map((l) => l.trim()).join(" / ")}\u201d`;
  if (!was.length) return `Added ${quoted(is)}`;
  return `${is.length ? "Was" : "Taken out"} ${quoted(was)}`;
};

/**
 * Where a part stands in a recording. The parts are asked for in seconds and recorded near them, so a
 * part's place is its share.
 */
export function stretchOf(
  parts: ReadonlyArray<{ seconds: number }>,
  at: number,
  length: number,
): { from: number; to: number } {
  const sum = (some: ReadonlyArray<{ seconds: number }>) => some.reduce((s, p) => s + p.seconds, 0);
  const share = length / (sum(parts) || 1);
  return { from: sum(parts.slice(0, at)) * share, to: sum(parts.slice(0, at + 1)) * share };
}

/** What is heard in a part, as it is read and typed: a sentence for each thing. */
export const directionOf = (sound: readonly string[]) =>
  sound
    // Some are labeled as what is new in the part, which their place already says.
    .map((s) => s.replace(/^new:\s*/iu, ""))
    .map((s) => `${s.charAt(0).toUpperCase()}${s.slice(1).replace(/\.$/u, "")}.`)
    .join(" ");

/** What a whole score is, a fact at a time: its length, its key, its pace and who sings. */
export const scoreFacts = (score: Score, seconds: number) => [
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`,
  score.key,
  `${score.tempo} BPM`,
  sungParts(score).length ? sungBy(score.voice) : "instrumental",
];

/**
 * One part of a score as text: its name, its length, the part it follows, its lyrics and a line for
 * each thing heard.
 */
export const partText = (
  part: Score["sections"][number],
  at: number,
  parts: ReadonlyArray<{ name: string }>,
) =>
  [
    `[${part.name}] ${Math.round(part.seconds)} seconds`,
    ...[parts[followedBy(part, at, parts.length) ?? -1]].flatMap((other) =>
      other ? [`Follows: ${other.name}`] : [],
    ),
    ...(part.words.length ? ["Lyrics:", ...part.words] : []),
    "Music:",
    ...part.sound.map((heard) => `- ${directionOf([heard])}`),
  ].join("\n");

/**
 * A score as one text, to be worked on elsewhere: each part under its name with its lyrics and a line
 * for each thing heard. It ends with what a part may hold, so what comes back can be pasted in. Whose
 * work the preset follows is not said.
 */
export const scoreText = (title: string, score: Score, seconds: number) =>
  [
    [title, scoreFacts(score, seconds).join(", "), score.idea].filter(Boolean).join("\n"),
    ...score.sections.map(partText),
    `${LIMITS} give back the parts that change, each laid out as above under its name in brackets, all in one block of text. Keep the names. A part has at most 29 lines of lyrics and 12 lines of music, each under 200 characters, and runs 3 to 120 seconds. Say in full what is heard in it, since it is recorded from its own lines alone. A part that should keep the rhythm and sound of another has a line under its name saying which, such as Follows: Verse 1. Never name an artist or a song.`,
  ].join("\n\n");

/** How the last of a copied score begins, which is said to whoever rewrites it. */
const LIMITS = "If this is rewritten:";

/** A part's name as a copied score has it, "[Verse 1] 26 seconds", whatever marks it came back in. */
const HEAD = /^\[([^\]]+)\](?:[\s,:-]*(\d+)\s*(?:s|secs?|seconds?)\b)?[\s.:]*$/iu;
const FIELD = /^(lyrics|music)\s*(?::\s*(.*))?$/iu;
const FOLLOWS = /^follows\s*:\s*(.+?)\.?$/iu;
const bareLine = (line: string) => line.replace(/^[\s#>*_`]+|[\s*_`]+$/gu, "");

/** Whether a text names parts as a copied score does, so that it is meant for more than one field. */
export const isScoreText = (text: string) =>
  text.split("\n").some((l) => HEAD.test(bareLine(l))) &&
  text.split("\n").some((l) => FIELD.test(bareLine(l)));

/**
 * A copied score read back into its parts, all of them or only those that were rewritten; what it
 * does not say of a part stays. Any part it cannot place refuses the whole, so nothing goes missing
 * unsaid.
 */
export function scorePasted(text: string, score: Score): Score | { error: string } {
  const found: Array<{
    name: string;
    seconds: number | null;
    follows: string | null;
    words: string[];
    sound: string[];
  }> = [];
  let field: "words" | "sound" | null = null;
  // Past the end of a list, what is said about it is not one more thing heard.
  let ended = false;
  for (const raw of text.split(/\r?\n/u)) {
    const line = bareLine(raw);
    const part = found.at(-1);
    if (line.startsWith(LIMITS)) break;
    const head = HEAD.exec(line);
    if (head) {
      found.push({
        name: (head[1] as string).trim(),
        seconds: head[2] ? Number(head[2]) : null,
        follows: null,
        words: [],
        sound: [],
      });
      field = null;
      continue;
    }
    if (!part) continue;
    // Said before its lyrics, where no line of a song can be taken for it.
    const follows = field ? null : FOLLOWS.exec(line);
    if (follows) {
      part.follows = follows[1] as string;
      continue;
    }
    const label = FIELD.exec(line);
    // A lyric may be the word alone; a label comes before what it names, once.
    const named = label?.[1]?.toLowerCase() === "lyrics" ? "words" : "sound";
    if (label && (label[2] !== undefined || (field !== named && !part[named].length))) {
      field = named;
      ended = false;
      if (label[2]) part[field].push(label[2]);
      continue;
    }
    const marked = /^\s*[-*\u2022]\s+/u.test(raw);
    if (!line) {
      ended = field === "sound" && part.sound.length > 0;
      continue;
    }
    if (!field) return { error: `Say which lines of ${part.name} are lyrics and which are music.` };
    if (field === "sound" && ended && !marked) continue;
    part[field].push(field === "sound" ? line.replace(/^[-\u2022]\s+/u, "") : line);
  }
  if (!found.length)
    return {
      error: "No part is named in it. Each begins with its name in brackets, as Copy all has it.",
    };
  const same = (a: string, b: string) => a.toLowerCase() === b.trim().toLowerCase();
  const placed = new Set<number>();
  let next = score;
  for (const part of found) {
    const places = score.sections.flatMap((s, i) => (same(part.name, s.name) ? [i] : []));
    if (!places.length) return { error: `This track has no part named ${part.name}.` };
    // Of several with one name, each is known by its turn, so all of them have to be there.
    if (places.length !== found.filter((f) => same(f.name, part.name)).length)
      return { error: `${part.name} is not there as many times as the track has it.` };
    const at = places.find((i) => !placed.has(i)) as number;
    placed.add(at);
    const was = next.sections[at] as Score["sections"][number];
    for (const one of ["words", "sound"] as const) {
      if (!part[one].length) continue;
      const none =
        one === "words" && /^\(?(?:none|no lyrics|instrumental)\)?\.?$/iu.test(part[one].join(" "));
      const set = partSet(next, at, one, none ? "" : part[one].join("\n"));
      if ("error" in set) return { error: `${was.name}: ${set.error}` };
      // Music read back as it was copied keeps the words it was recorded from.
      if (one === "words" || !playedAlike(was, set.sections[at] as typeof was)) next = set;
    }
    if (part.follows) {
      const named = part.follows;
      const other = /^(?:none|no one|nothing)$/iu.test(named)
        ? null
        : score.sections.findIndex((s) => same(named, s.name));
      if (other === -1) return { error: `${was.name}: this track has no part named ${named}.` };
      const led = partFollows(next, at, other);
      if ("error" in led) return { error: `${was.name}: ${led.error}` };
      next = led;
    }
    if (part.seconds !== null && part.seconds !== Math.round(was.seconds)) {
      const timed = partTimed(next, at, part.seconds);
      if ("error" in timed) return { error: `${was.name}: ${timed.error}` };
      next = timed;
    }
  }
  return next;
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
