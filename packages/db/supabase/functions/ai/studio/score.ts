// A score, as Claude writes it and a person edits it, and the plan ElevenLabs is asked to play from
// it. The score is ours and says nothing of the provider, so another model could play the same
// piece; the plan is made here alone. Everything a take was asked is in its plan.

import {
  changedParts,
  followedBy,
  isAgain,
  isResung,
  isVoice,
  type Kept,
  keptOf,
  playedAlike,
  singsAlike,
  type Voice,
} from "../../_shared/contract/index.ts";
import type { Row } from "../../_shared/db.ts";

/** One part of a piece: how long, what is heard, what is sung, and the verses it came from. */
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

export type Sound = Pick<
  Row<"music_sounds">,
  "artist" | "work" | "description" | "wanted" | "refused" | "tempo_low" | "tempo_high" | "look"
>;

/** No sound chosen: nothing is wanted, refused or held to beyond what the team's own line says. */
export const FREESTYLE: Sound = {
  artist: "",
  work: "",
  description: "",
  wanted: [],
  refused: [],
  tempo_low: 30,
  tempo_high: 220,
  look: "",
};

/** Whose work a sound follows, which only the team and Claude are told. */
export type Named = Pick<Sound, "artist" | "work">;

const letters = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "");

/**
 * The names of who a sound follows that a text gives away. A name of several words is found however
 * it is written, and so is each word of a person's written as a name; a name of one word, which may
 * be a plain word too, only where it is written as a name.
 */
export function namesIn(text: string, { artist, work }: Named): string[] {
  const plain = letters(text);
  const holds = (name: string, any: boolean) =>
    new RegExp(
      `(?<![\\p{L}\\p{N}])${letters(name).replace(/[\\^$.*+?()[\]{}|]/gu, "\\$&")}(?![\\p{L}\\p{N}])`,
      any ? "iu" : "u",
    ).test(plain);
  const whole = [artist, work].map((n) => n.trim()).filter(Boolean);
  const parts = artist.split(/\s+/u).filter((w) => w.length > 3 && /^\p{Lu}/u.test(w));
  return [
    ...new Set([
      ...whole.filter((n) => holds(n, /\s/u.test(n))),
      ...parts.filter((n) => holds(n, false)),
    ]),
  ];
}

const unnamed = (texts: readonly string[], follows: Named) =>
  namesIn(texts.join("\n"), follows).map((n) => `It names "${n}"; say what is heard instead.`);

/** Everything a score says that may be sent on or read by others. */
const saidIn = (score: Score) => [
  score.idea,
  ...score.sections.flatMap((s) => [s.name, ...s.sound, ...s.words]),
];

/** What a plan about to be sent says of who its sound follows; nothing where it is as it should be. */
export const namesInPlan = (plan: Plan, follows: Named) =>
  namesIn(
    plan.chunks
      .flatMap((c) => ("text" in c ? [c.text, ...c.positive_styles, ...c.negative_styles] : []))
      .join("\n"),
    follows,
  );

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
 * was asked it is the score's own to settle. Where a person chose the voice, no other is in it.
 */
export function readScore(
  value: unknown,
  want: {
    seconds: number | null;
    sung: boolean;
    voice?: Voice | null;
    /** Whether a person chose that voice, so that no other is heard at all. */
    alone?: boolean;
    sound: Pick<Sound, "tempo_low" | "tempo_high"> & Named;
  },
): { score: Score; problems: string[] } {
  const v = (value ?? {}) as Record<string, unknown>;
  const problems: string[] = [];
  const sections = (Array.isArray(v.sections) ? v.sections : []).map((raw) => readSection(raw));
  const score: Score = {
    idea: text(v.idea, 600),
    key: text(v.key, 60),
    tempo: Math.round(Number(v.tempo)) || 0,
    ...(want.sung && isVoice(v.voice) ? { voice: v.voice } : {}),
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
  if (want.sung && want.voice) {
    if (score.voice !== want.voice) problems.push(`It is to be sung by ${SINGERS[want.voice]}.`);
    sections.forEach((s, i) => {
      if (want.voice && want.alone && hearsOther(s, want.voice))
        problems.push(`Section ${i + 1}: only ${SINGERS[want.voice]} is heard in the piece.`);
    });
  }
  problems.push(...unnamed(saidIn(score), want.sound));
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

/** Who sings, as Claude is told it and says it. */
export const SINGERS: Record<Voice, string> = {
  female: "a female voice",
  male: "a male voice",
  both: "a female and a male voice",
};
const SAID = {
  female: /\b(?:female|wom[ae]n|soprano|mezzo|alto)\b/iu,
  male: /\b(?:male|m[ae]n|tenor|baritone)\b/iu,
};
/** Whether a section asks for the voice the piece is not sung by. */
export const hearsOther = (s: Pick<Section, "sound">, voice: Voice) =>
  voice !== "both" && s.sound.some((t) => SAID[voice === "female" ? "male" : "female"].test(t));

function readSection(raw: unknown): Section {
  const s = (raw ?? {}) as Record<string, unknown>;
  return {
    // The provider reads a section's name between brackets.
    name: text(s.name, 100).replace(/[[\]{}]/gu, ""),
    seconds: Math.round(Number(s.seconds)) || 0,
    sound: texts(s.sound, 12).map((t) => t.replace(/^new:\s*/iu, "")),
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
/** What a sound refuses of a voice, which a sung section leaves out. */
const VOICE = /\b(vocals?|voices?|sing(?:ing|ers?)?|sung|choirs?|lyrics)\b/iu;

/** How a sung section asks for its voice. */
const VOCALS: Record<Voice | "any", string[]> = {
  any: ["clear lead vocal"],
  female: ["clear female lead vocal"],
  male: ["clear male lead vocal"],
  both: ["clear female and male lead vocals"],
};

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
  condition_strength?: "low" | "medium" | "high";
}
/** ElevenLabs' composition plan for its second music models: parts made, and parts kept as they are. */
export interface Plan {
  chunks: Array<Made | Span>;
}

/** The longest stretch of a song another may be conditioned on. */
const REFERENCE_MS = 30_000;

/**
 * How many of a sound's traits, the first, are heard in every section. All of them in each made every
 * section the same: the rest are a palette the score brings in and takes out.
 */
export const CORE = 2;

const wordsIn = (text: string) =>
  letters(text)
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((w) => w.length > 2)
    .map((w) => w.replace(/s$/u, ""));

/**
 * Whether a section asks by name for something its sound refuses, "low drums" where drums are kept
 * out, which lets it in there: what is asked for and refused at once is not played.
 */
export function letsIn(section: Pick<Section, "sound">, refused: string): boolean {
  const asked = new Set(section.sound.flatMap(wordsIn));
  return refused
    .split(/\band\b|\bor\b|\bof\b|,/u)
    .map(wordsIn)
    .some((words) => words.length > 0 && words.every((w) => asked.has(w)));
}

function made(score: Score, section: Section, sound: Sound, traits = CORE): Made {
  const sung = section.words.length > 0;
  const refused = sound.refused.filter((r) => !letsIn(section, r));
  // What is particular to the section leads, then what holds the piece and the sound together.
  const styles = [
    ...section.sound,
    `${score.tempo} BPM`,
    ...(score.key ? [score.key] : []),
    ...sound.wanted.slice(0, traits),
    ...(sung ? VOCALS[score.voice ?? "any"] : ["instrumental only"]),
  ];
  // The other voice is kept out by name, since a lead asked for is not always the lead sung.
  const other = score.voice === "female" ? "male" : score.voice === "male" ? "female" : null;
  const unheard =
    other && score.voice && !hearsOther(section, score.voice) ? [`${other} vocals`] : [];
  return {
    text: [`[${section.name}]`, ...section.words].join("\n"),
    duration_ms: Math.round(section.seconds * 1000),
    positive_styles: [...new Set(styles)].slice(0, 50),
    negative_styles: [
      ...new Set(
        sung ? [...unheard, ...refused.filter((r) => !VOICE.test(r))] : [...NO_VOICE, ...refused],
      ),
    ].slice(0, 50),
    context_adherence: "high",
  };
}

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

/** The whole piece, its first section conditioned on the sound's kept sample, which carries through. */
export function planOf(
  score: Score,
  sound: Sound,
  held: Reference | null = null,
  traits = CORE,
): Plan {
  const chunks = score.sections.map((s) => made(score, s, sound, traits));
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
/** The longest that can be kept in one piece; what runs on is kept in the next. */
const KEPT_AT_MOST_MS = 120_000;

/**
 * A take changed only where its score is: what is the same is kept as it was recorded, in stretches as
 * long as they run, and a section with the same music is held closely to how it was played, but for one
 * that sings other words or was sung wrong: held to that recording, it sings the old words again. One
 * whose start was right keeps that start, and only the rest of it is made. One told to follow another
 * part is held to that part's recording instead, which its own lines cannot say as well. What the recording ended too
 * soon to hold is left out rather than asked for past its end.
 */
export function revisePlan(
  before: Score,
  after: Score,
  sound: Sound,
  song: string,
  ms: number,
): Plan {
  const changed = changedParts(before, after) ?? after.sections.map((_, i) => i);
  const chunks: Plan["chunks"] = [];
  let from = 0;
  const keep = (start: number, end: number) => {
    if (end - start < KEPT_MS) return;
    const last = chunks.at(-1);
    if (
      last &&
      "song_id" in last &&
      last.range.end_ms === start &&
      end - last.range.start_ms <= KEPT_AT_MOST_MS
    )
      last.range.end_ms = end;
    else chunks.push({ song_id: song, range: { start_ms: start, end_ms: end } });
  };
  const spanOf = (at: number) => {
    const sum = (to: number) => before.sections.slice(0, to).reduce((ms, s) => ms + s.seconds, 0);
    const start = sum(at) * 1000;
    return { start_ms: start, end_ms: Math.min(sum(at + 1) * 1000, start + REFERENCE_MS, ms) };
  };
  const follow = (part: Made, s: Section, at: number) => {
    const other = followedBy(s, at, before.sections.length);
    if (other === null) return false;
    const range = spanOf(other);
    if (range.end_ms - range.start_ms < KEPT_MS) return false;
    part.conditioning_ref = { song_id: song, range };
    // Any closer, and it might sing that part's words; any less, and it keeps little of its rhythm.
    part.condition_strength = "medium";
    return true;
  };
  after.sections.forEach((s, i) => {
    const was = before.sections[i];
    const start = from;
    from += (was?.seconds ?? 0) * 1000;
    const end = Math.min(from, ms);
    const recorded = end - start >= KEPT_MS;
    if (changed.includes(i)) {
      const resung = s.words.length > 0 && isResung(before, after);
      const sofar = was && !resung ? keptOf(was, s) : null;
      const stays = sofar ? Math.round(sofar.seconds * 1000) : 0;
      if (sofar && start + stays <= end) {
        keep(start, start + stays);
        const rest = made(
          after,
          { ...s, seconds: s.seconds - stays / 1000, words: s.words.slice(sofar.lines) },
          sound,
        );
        follow(rest, s, i);
        chunks.push(rest);
        return;
      }
      const again = made(after, s, sound);
      // Held to how it was played, the voice and the words of the one before would come out again.
      const echoes = was && ((was.words.length > 0 && !singsAlike(was, s)) || isAgain(was, s));
      // Another voice would come with the recording of the part it follows.
      const follows = !resung && follow(again, s, i);
      if (!follows && recorded && was && playedAlike(was, s) && !echoes && !resung) {
        again.conditioning_ref = {
          song_id: song,
          range: { start_ms: start, end_ms: Math.min(end, start + REFERENCE_MS) },
        };
        again.condition_strength = "high";
      }
      chunks.push(again);
      return;
    }
    keep(start, end);
  });
  return { chunks };
}

/** A score as a recording has it: what was kept to make it is kept no longer. */
export const asRecorded = (score: Score): Score => ({
  ...score,
  sections: score.sections.map(({ kept: _, ...s }) => s),
});

/** What a drafted sound replaces of a sound's row. */
export type SoundDraft = Pick<
  Sound,
  "description" | "wanted" | "refused" | "tempo_low" | "tempo_high" | "look"
>;

/** A sound read from what Claude answered, and what is wrong with it; `follows` is whose it is. */
export function readSound(
  value: unknown,
  follows: Named,
): { sound: SoundDraft; problems: string[] } {
  const v = (value ?? {}) as Record<string, unknown>;
  const tempo = (n: unknown) => Math.min(220, Math.max(30, Math.round(Number(n)) || 90));
  const ends = [tempo(v.tempo_low), tempo(v.tempo_high)];
  const sound = {
    description: text(v.description, 2000),
    wanted: texts(v.wanted, 12),
    refused: texts(v.refused, 12),
    tempo_low: Math.min(...ends),
    tempo_high: Math.max(...ends),
    look: text(v.look, 1000),
  };
  const problems: string[] = [];
  if (!sound.description) problems.push("There is no description.");
  if (sound.wanted.length < 3) {
    problems.push("There are fewer than three styles.");
  }
  problems.push(
    ...unnamed([sound.description, ...sound.wanted, ...sound.refused, sound.look], follows),
  );
  return { sound, problems };
}
