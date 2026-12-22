// A score, as Claude writes it and a person edits it, and the plan ElevenLabs is asked to play from
// it. The score is ours and says nothing of the provider, so another model could play the same
// piece; the plan is made here alone. Everything a take was asked is in its plan.

import type { Row } from "../../_shared/db.ts";

/** One part of a piece: how long, what is heard, what is sung, and the verses it came from. */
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

export type Sound = Pick<
  Row<"music_sounds">,
  | "name"
  | "inspiration"
  | "description"
  | "wanted"
  | "refused"
  | "tempo_low"
  | "tempo_high"
  | "voices"
  | "look"
> & {
  /** The one of its voices this piece is sung in; empty where none is given. */
  voice: string;
};

/** No sound chosen: nothing is wanted, refused or held to beyond what the team's own line says. */
export const FREESTYLE: Sound = {
  name: "",
  inspiration: "",
  description: "",
  wanted: [],
  refused: [],
  tempo_low: 30,
  tempo_high: 220,
  voices: [],
  voice: "",
  look: "",
};

/** The stretch of a recording ElevenLabs keeps that a new piece is held to. */
export interface Reference {
  song: string;
  start: number;
  end: number;
}

export const secondsOf = (score: Score) => score.sections.reduce((sum, s) => sum + s.seconds, 0);

const text = (value: unknown, most: number) =>
  typeof value === "string" ? value.trim().slice(0, most) : "";
const texts = (value: unknown, most: number) =>
  (Array.isArray(value) ? value : [])
    .map((v) => text(v, 200))
    .filter(Boolean)
    .slice(0, most);

/**
 * A score read from what Claude answered: tidied where a slip is harmless, and what is wrong with
 * it where it is not. Its length may stray a tenth from what was asked, or five seconds; where none
 * was asked it is the score's own to settle.
 */
export function readScore(
  value: unknown,
  want: {
    seconds: number | null;
    sung: boolean;
    sound: Pick<Sound, "tempo_low" | "tempo_high">;
  },
): { score: Score; problems: string[] } {
  const v = (value ?? {}) as Record<string, unknown>;
  const problems: string[] = [];
  const sections = (Array.isArray(v.sections) ? v.sections : []).map((raw) => readSection(raw));
  const score: Score = {
    idea: text(v.idea, 600),
    key: text(v.key, 60),
    tempo: Math.round(Number(v.tempo)) || 0,
    sections,
  };
  if (!score.idea) problems.push("There is no idea.");
  if (!score.key) problems.push("There is no key.");
  if (score.tempo < want.sound.tempo_low || score.tempo > want.sound.tempo_high) {
    problems.push(
      `The tempo is ${score.tempo}; it must be ${want.sound.tempo_low} to ${want.sound.tempo_high}.`,
    );
  }
  if (!sections.length || sections.length > 30) {
    problems.push(`There are ${sections.length} sections; there must be 1 to 30.`);
  }
  sections.forEach((s, i) => {
    problems.push(...problemsIn(s, want.sung).map((p) => `Section ${i + 1}: ${p}`));
  });
  if (want.sung && !sections.some((s) => s.words.length)) {
    problems.push("No section has words.");
  }
  const total = secondsOf(score);
  if (want.seconds === null) {
    if (total < 30 || total > 600) {
      problems.push(`The sections come to ${total} seconds; 30 to 600 are allowed.`);
    }
  } else if (Math.abs(total - want.seconds) > Math.max(5, want.seconds / 10)) {
    problems.push(`The sections come to ${total} seconds; they must come to ${want.seconds}.`);
  }
  return { score, problems };
}

export function readSection(raw: unknown): Section {
  const s = (raw ?? {}) as Record<string, unknown>;
  return {
    // The provider reads a section's name between brackets.
    name: text(s.name, 100).replace(/[[\]{}]/gu, ""),
    seconds: Math.round(Number(s.seconds)) || 0,
    sound: texts(s.sound, 12),
    words: texts(s.words, 29),
    verses: texts(s.verses, 20).filter((k) => /^\d{1,3}:\d{1,3}(-\d{1,3})?$/u.test(k)),
  };
}

export function problemsIn(s: Section, sung: boolean): string[] {
  const problems: string[] = [];
  if (!s.name) problems.push("it has no name.");
  if (s.seconds < 3 || s.seconds > 120) {
    problems.push(`it is ${s.seconds} seconds; 3 to 120 are allowed.`);
  }
  if (!s.sound.length) problems.push("it does not say what is heard.");
  if (!sung && s.words.length) {
    problems.push("it has words, and the piece is not sung.");
  }
  return problems;
}

/** What a piece without a singer refuses, said in every section since a plan has no such switch. */
const NO_VOICE = ["vocals", "singing", "choir", "humming", "spoken word"];

interface Span {
  song_id: string;
  range: { start_ms: number; end_ms: number };
}
interface Made {
  text: string;
  duration_ms: number;
  positive_styles: string[];
  negative_styles: string[];
  context_adherence: "high";
  conditioning_ref?: Span;
  condition_strength?: "low";
}
/** ElevenLabs' composition plan for its second music models: parts made, and parts kept as they are. */
export interface Plan {
  chunks: Array<Made | Span>;
}

/** The longest stretch of a song another may be conditioned on. */
const REFERENCE_MS = 30_000;

function made(score: Score, section: Section, sound: Sound): Made {
  const sung = section.words.length > 0;
  // What is particular to the section leads, then what holds the piece and the sound together.
  const styles = [
    ...section.sound,
    `${score.tempo} BPM`,
    ...(score.key ? [score.key] : []),
    ...sound.wanted,
    ...(sung ? [singing(sound.voice) || "clear lead vocal"] : ["instrumental only"]),
  ];
  return {
    text: [`[${section.name}]`, ...section.words].join("\n"),
    duration_ms: section.seconds * 1000,
    positive_styles: [...new Set(styles)].slice(0, 50),
    negative_styles: [...new Set([...(sung ? [] : NO_VOICE), ...sound.refused])].slice(0, 50),
    context_adherence: "high",
  };
}

/** A voice as it is asked for, its short name the start of the phrase: "Low baritone: weathered, close". */
const singing = (voice: string) => voice.replace(/^([^:]{1,30}):\s*/u, "$1, ");

/** The half minute of a recording where it is fullest, which says most about its sound. */
export function referenceIn(song: string, seconds: number, peaks: number[]): Reference {
  const ms = Math.floor(seconds * 1000);
  const step = ms / Math.max(1, peaks.length);
  const width = Math.max(1, Math.floor(REFERENCE_MS / step));
  let best = 0;
  let most = -1;
  for (let i = 0; i + width <= peaks.length; i++) {
    const sum = peaks.slice(i, i + width).reduce((a, b) => a + b, 0);
    if (sum > most) [best, most] = [i, sum];
  }
  const start = Math.floor(best * step);
  return { song, start, end: Math.min(ms, start + REFERENCE_MS) };
}

/** What a sample's melody may do, and how one may open: a sound is heard in more than one tune. */
const MELODIES = [
  "a melody that climbs slowly and falls back",
  "a low, slow theme in long held notes",
  "a short rhythmic figure, turned over and over",
  "a call and its answer between two instruments",
  "a winding, ornamented line over a held note",
  "a wide leap, then small steps back down",
  "a falling melody, each phrase lower than the last",
  "a sparse melody with silence between its phrases",
];
const OPENINGS = [
  ["the lead instrument alone, close and clear", "the rest arriving beneath it"],
  ["the rhythm alone", "the melody entering over it"],
  ["one held note and the room around it", "the instruments entering one by one"],
  ["everything together from the first beat"],
];
const HOMES = [
  "C",
  "C sharp",
  "D",
  "E flat",
  "E",
  "F",
  "F sharp",
  "G",
  "A flat",
  "A",
  "B flat",
  "B",
];

/**
 * What a sample of a sound plays: half a minute of it, in a piece of its own. Asked for in the same
 * words, samples come out alike, so each draws its melody, its opening, its home note and its tempo
 * within the sound's; what stays the same is the sound. Its length is what claim_music_job holds for
 * one.
 */
export function sampleOf(
  sound: Pick<Sound, "tempo_low" | "tempo_high">,
  random: () => number = Math.random,
): Score {
  const one = <T>(of: readonly T[]) => of[Math.floor(random() * of.length)] as T;
  const melody = one(MELODIES);
  return {
    idea: "",
    key: `centered on ${one(HOMES)}`,
    tempo: sound.tempo_low + Math.floor(random() * (sound.tempo_high - sound.tempo_low + 1)),
    sections: [
      { name: "Opening", seconds: 10, sound: [...one(OPENINGS), melody], words: [], verses: [] },
      {
        name: "Theme",
        seconds: 20,
        sound: ["everything playing together", melody],
        words: [],
        verses: [],
      },
    ],
  };
}

/** A sound with another of its traits said first, so another of its instruments may lead. */
export function ledAnew(sound: Sound, random: () => number = Math.random): Sound {
  const at = Math.floor(random() * sound.wanted.length);
  return { ...sound, wanted: [...sound.wanted.slice(at), ...sound.wanted.slice(0, at)] };
}

/** What every voice sings, so that only the voice differs from one to the next. */
const VOICED = ["You kept the night, and You keep me still", "Morning comes softly over the hill"];

/**
 * What one of a sound's voices sings to be heard: the same two lines for each, at the middle of the
 * sound's tempo, close and at once, with the sound beneath. No key is asked for, so each sings where it
 * sits. Its length is what claim_music_job holds for one.
 */
export function voicing(sound: Sound): Score {
  return {
    idea: "",
    key: "",
    tempo: Math.round((sound.tempo_low + sound.tempo_high) / 2),
    sections: [
      {
        name: "Verse",
        seconds: 20,
        sound: [
          singing(sound.voice),
          "the voice close and clear, singing from the first beat",
          "the instruments low beneath it",
        ],
        words: VOICED,
        verses: [],
      },
    ],
  };
}

/** The whole piece, its first section conditioned on the sound's kept sample, which carries through. */
export function planOf(score: Score, sound: Sound, held: Reference | null = null): Plan {
  const chunks = score.sections.map((s) => made(score, s, sound));
  const first = chunks[0];
  if (first && held) {
    first.conditioning_ref = {
      song_id: held.song,
      range: { start_ms: held.start, end_ms: held.end },
    };
    // Lightly, for its character: the key, the melody and the shape are the score's to settle.
    first.condition_strength = "low";
  }
  return { chunks };
}

/** The shortest stretch of a song that can be kept. */
const KEPT_MS = 50;

/**
 * A take with one section made again and every other kept as it was recorded. What the recording
 * ended too soon to hold is left out rather than asked for past its end.
 */
export function mendPlan(score: Score, sound: Sound, at: number, song: string, ms: number): Plan {
  let from = 0;
  return {
    chunks: score.sections.flatMap((s, i): Plan["chunks"] => {
      const start = from;
      from += s.seconds * 1000;
      if (i === at) return [made(score, s, sound)];
      const end = Math.min(from, ms);
      return end - start < KEPT_MS
        ? []
        : [{ song_id: song, range: { start_ms: start, end_ms: end } }];
    }),
  };
}

/** What a drafted sound replaces of a sound's row. */
export type SoundDraft = Pick<
  Sound,
  "name" | "description" | "wanted" | "refused" | "tempo_low" | "tempo_high" | "voices" | "look"
>;

/** A sound read from what Claude answered, and what is wrong with it. */
export function readSound(value: unknown): { sound: SoundDraft; problems: string[] } {
  const v = (value ?? {}) as Record<string, unknown>;
  const tempo = (n: unknown) => Math.min(220, Math.max(30, Math.round(Number(n)) || 90));
  const ends = [tempo(v.tempo_low), tempo(v.tempo_high)];
  const sound = {
    name: text(v.name, 60),
    description: text(v.description, 2000),
    wanted: texts(v.wanted, 12),
    refused: texts(v.refused, 12),
    tempo_low: Math.min(...ends),
    tempo_high: Math.max(...ends),
    voices: texts(v.voices, 6),
    look: text(v.look, 1000),
  };
  const problems: string[] = [];
  if (!sound.name) problems.push("There is no name.");
  if (!sound.description) problems.push("There is no description.");
  if (sound.wanted.length < 3) {
    problems.push("There are fewer than three styles.");
  }
  if (sound.voices.length < 2) problems.push("There are fewer than two voices.");
  return { sound, problems };
}
