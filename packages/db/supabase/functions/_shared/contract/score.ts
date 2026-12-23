// What two scores of one track have in common: which parts would be heard as they are, and which
// are to be made again. The dashboard says it before anything is recorded, and the studio records by
// it, so both ask here.

/** Who sings a piece: a woman, a man, or both. */
export const VOICES = ["female", "male", "both"] as const;
export type Voice = (typeof VOICES)[number];
export const isVoice = (v: unknown): v is Voice => VOICES.some((k) => k === v);

interface Part {
  seconds: number;
  sound: readonly string[];
  words: readonly string[];
  /** When it was asked to be recorded again as it is written, for one sung or played wrong. */
  again?: number | undefined;
  /** How much of its start stays as it was recorded when it is. */
  kept?: Kept | undefined;
  /** The place of the part whose recording it is held to, so that it is played like that one. */
  follows?: number | undefined;
}
/** The start of a part that is right as it was recorded: how long it is, and the lines sung in it. */
export interface Kept {
  seconds: number;
  lines: number;
}
interface Scored {
  key: string;
  tempo: number;
  /** Scores written before it was asked for do not say. */
  voice?: Voice | null | undefined;
  sections: readonly Part[];
}

const heard = (texts: readonly string[]) =>
  texts
    // Some directions are labeled as what is new in the part, which their place already says.
    .map((t) => t.replace(/^\s*new:/iu, ""))
    .join("\n")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Whether a part is played alike in both; a comma or a capital put right is not a change. */
export const playedAlike = (a: Part, b: Part) => heard(a.sound) === heard(b.sound);

/** Whether a part sings the same words in both. */
export const singsAlike = (a: Part, b: Part) => heard(a.words) === heard(b.words);

/** Whether a part was asked for again since the other was recorded. */
export const isAgain = (before: Part, after: Part) => !!after.again && after.again !== before.again;

/** The shortest a part, or what is left of one, may be recorded. */
export const LEAST_SECONDS = 3;

/**
 * What stays of a part's start as it was recorded, or null where nothing can: the part has to be asked
 * for again since that recording, and what is kept has to be there in it, sing what is still written,
 * and leave enough after it to record.
 */
export function keptOf(was: Part, is: Part): Kept | null {
  const { kept } = is;
  if (!kept || !isAgain(was, is) || !(kept.seconds >= LEAST_SECONDS)) return null;
  if (!Number.isInteger(kept.lines) || kept.lines < 0) return null;
  if (kept.seconds > was.seconds || kept.seconds > is.seconds - LEAST_SECONDS) return null;
  const sung = (p: Part) => heard(p.words.slice(0, kept.lines));
  return kept.lines <= Math.min(was.words.length, is.words.length) && sung(was) === sung(is)
    ? kept
    : null;
}

/** The place of the part one is played like, or null where it follows none there is. */
export const followedBy = (
  part: Pick<Part, "follows">,
  at: number,
  parts: number,
): number | null =>
  part.follows !== undefined &&
  Number.isInteger(part.follows) &&
  part.follows >= 0 &&
  part.follows < parts &&
  part.follows !== at
    ? part.follows
    : null;

/** Whether someone else sings; a score that does not say who is changed by its directions alone. */
export const isResung = (before: Pick<Scored, "voice">, after: Pick<Scored, "voice">) =>
  !!before.voice && !!after.voice && before.voice !== after.voice;

/**
 * The parts, by their place, that would be heard differently, or null where it is another piece
 * altogether: in another key, at another pace, in more or fewer parts or with none of its music kept,
 * nothing recorded would join it.
 */
export function changedParts(before: Scored, after: Scored): number[] | null {
  if (
    before.key !== after.key ||
    before.tempo !== after.tempo ||
    before.sections.length !== after.sections.length
  )
    return null;
  const was = (i: number) => before.sections[i] as Part;
  if (!after.sections.some((s, i) => playedAlike(was(i), s))) return null;
  const resung = isResung(before, after);
  return after.sections.flatMap((s, i) =>
    !(resung && s.words.length) &&
    was(i).seconds === s.seconds &&
    playedAlike(was(i), s) &&
    singsAlike(was(i), s) &&
    was(i).follows === s.follows &&
    !isAgain(was(i), s)
      ? []
      : [i],
  );
}
