// Claude's part of the music studio: a typed line read into a track, a score written from its sound
// and its subject, and a sound drafted from whose work it
// follows. The instructions are the `music-read`, `music-score` and `music-sound` prompts, edited
// on the dashboard; the checks here and in score.ts decide what is kept.

import { changedParts, slug, VOICES, type Voice } from "../../_shared/contract/index.ts";
import { ask, readJson, type Tally, WRITER } from "../write/common.ts";
import {
  CORE,
  FREESTYLE,
  hearsOther,
  type Named,
  namesIn,
  readScore,
  readSound,
  type Score,
  SINGERS,
  type Sound,
  type SoundDraft,
} from "./score.ts";

/** The most one score may cost: two requests of 8,000 tokens out and a long passage in. */
export const SCORE_DOLLARS = 0.5;
const MAX_TOKENS = 8000;

/** How long a piece usually runs, for one whose length nothing settles. */
const USUAL_SECONDS = 180;

export interface Asked {
  sound: Sound;
  title: string;
  brief: string;
  /** What the team typed, word for word: the line, or its notes on the lyrics it gave. */
  said: string;
  /** The verses it begins from, in order, with the headings above them; empty where none are. */
  passage: string;
  sung: boolean;
  /** Who sings it, chosen or as the score has it; null leaves it to the score. */
  voice: Voice | null;
  /** Whether a person chose that voice, so that no other is heard at all. */
  alone: boolean;
  /** What a person gave to be sung, word for word; empty where the words are left to the score. */
  words: string;
  /** How long it runs; null leaves it to the score. */
  seconds: number | null;
  /** What the team wants of this score alone. */
  note: string;
  /** The score as it stands, when it is written again. */
  before: Score | null;
  /** What came of earlier takes in this sound, the newest first, a line each. */
  learned: string[];
  /** The sound's other pieces as they were written, the newest first, a line each. */
  others: string[];
}

export type AskClaude = typeof ask;

const strings = { type: "array", items: { type: "string" } };
const SECTION = {
  type: "object",
  additionalProperties: false,
  required: ["name", "seconds", "sound", "words", "verses"],
  properties: {
    name: { type: "string" },
    seconds: { type: "integer" },
    sound: strings,
    words: strings,
    verses: strings,
  },
};
const SCORE = {
  type: "object",
  additionalProperties: false,
  required: ["sung", "voice", "idea", "key", "tempo", "sections"],
  properties: {
    sung: { type: "boolean" },
    voice: { type: "string", enum: [...VOICES, "none"] },
    idea: { type: "string" },
    key: { type: "string" },
    tempo: { type: "integer" },
    sections: { type: "array", items: SECTION },
  },
};

const line = (name: string, value: string) => (value.trim() ? `${name}: ${value.trim()}\n` : "");

const soundText = (s: Sound, sung = false) =>
  `The sound\nWhose work it follows (never write either name): ${
    s.work ? `${s.artist}, and of theirs ${s.work}` : s.artist
  }\n${line("What it is", s.description)}${line(
    "Heard in every section already, so do not repeat it",
    s.wanted.slice(0, CORE).join("; "),
  )}${line(
    "Its palette, for a section to bring in and a later one to take out",
    s.wanted.slice(CORE).join("; "),
  )}${line(
    "Kept out of a section unless it asks for it by name, which one may where the piece needs the contrast",
    s.refused.join("; "),
  )}Tempo: ${s.tempo_low} to ${s.tempo_high} BPM, one tempo for the piece\n${
    sung
      ? "This piece is sung in it. The voice belongs to the sound: say in each sung section what kind of voice it is, how it is sung and how near it stands, and leave it room among the instruments"
      : "It is instrumental: no voice of any kind"
  }.\n`;

/** Whether the team typed something of its own, and not lyrics alone, whose first line then stands for it. */
const typed = ({ said, words }: Pick<Asked, "said" | "words">) =>
  said.trim() !== "" && !words.split("\n").some((l) => l.trim() === said.trim());

/** Freestyle: the team's own words stand where a sound would, or the lyrics where they gave only those. */
const freeText = ({ said, words }: Pick<Asked, "said" | "words">) =>
  `${
    !typed({ said, words })
      ? "No sound is chosen and the team gave only the lyrics. Settle how it sounds from them: what they say, how they move, where they turn, and the voice that would sing them."
      : `No sound is chosen: how it sounds is for the team's own line to say, word for word:\n${said.trim()}\nFollow every instrument, rhythm, pace, voice and mood it names, and settle yourself only what it leaves open.`
  }\nTempo: ${FREESTYLE.tempo_low} to ${FREESTYLE.tempo_high} BPM, one tempo for the piece\n`;

/** Whether what was written is sung: what the person asks for this time decides it, over how it stood. */
function sungIn(reply: unknown, stood: boolean): boolean {
  const said = (reply as { sung?: unknown } | null)?.sung;
  return typeof said === "boolean" ? said : stood;
}

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Lyrics as they are sung: a line that only names a part, "[Chorus]", is not. */
const sungLines = (words: string) =>
  words
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => plain(l) && !/^[[(][^\])]*[\])]$/u.test(l));

/** The lines a person gave to be sung that a score leaves out, changes or moves. */
export function unsungIn(words: string, score: Score): string[] {
  const sung = ` ${plain(score.sections.flatMap((s) => s.words).join(" "))} `;
  let from = 0;
  return sungLines(words).filter((l) => {
    const line = ` ${plain(l)} `;
    const at = sung.indexOf(line, from);
    // The space after one line is the space before the next.
    if (at >= 0) from = at + line.length - 1;
    return at < 0;
  });
}

/** The lines a score sings that no one gave it. */
export function addedIn(words: string, score: Score): string[] {
  // A line in round brackets may be a voice behind the lead, so it may be sung and need not be.
  const given = ` ${plain(words.replace(/^\s*\[[^\]]*\]\s*$/gmu, ""))} `;
  return score.sections
    .flatMap((s) => s.words)
    .filter((l) => plain(l) && !given.includes(` ${plain(l)} `));
}

const asSung = (words: string) => plain(sungLines(words).join(" "));
const wordsIn = (score: Score) => score.sections.flatMap((s) => s.words).join("\n");

/**
 * Whether the lyrics given are other than those the score sings, so that a person has just changed
 * them: then they are sung as given, whatever else is asked for.
 */
const reworded = ({ words, before }: Pick<Asked, "words" | "before">) =>
  words !== "" && (!before || asSung(words) !== asSung(wordsIn(before)));

/**
 * A score to be written again without the lines its lyrics no longer have, or have fewer times, and
 * the sections they stood in. Left in sight, they came back.
 */
function without(words: string, before: Score): { score: Score; emptied: number[] } {
  const gone = new Set(addedIn(words, before));
  const left = new Map<string, number>();
  for (const l of words.split("\n").map(plain)) left.set(l, (left.get(l) ?? 0) + 1);
  const stays = (l: string) => {
    const times = left.get(plain(l));
    if (times !== undefined) left.set(plain(l), times - 1);
    return !gone.has(l) && times !== 0;
  };
  const sections = before.sections.map((s) => ({ ...s, words: s.words.filter(stays) }));
  return {
    score: { ...before, sections },
    emptied: sections.flatMap((s, i) =>
      s.words.length < (before.sections[i]?.words.length ?? 0) ? [i + 1] : [],
    ),
  };
}

/** A request about one part alone, as a track's page words it: "Only part 3, Chorus: ...". */
const ONLY = /^Only part (\d+),/u;

/**
 * A score written again with every part no one asked about as it stood, which a model told to leave it
 * alone may still reword, and each rewording is a part recorded again. Where only the lyrics were
 * changed that is all of its music; where one part was pointed at, every other part.
 */
export function keptIn(score: Score, asked: Asked): { score: Score; problems: string[] } {
  const { before, note, seconds } = asked;
  const only = Number(ONLY.exec(note)?.[1] ?? 0);
  if (!before || !(only || (!note && reworded(asked)))) return { score, problems: [] };
  const all = before.sections.length;
  if (score.sections.length !== all)
    // Lyrics much longer or shorter may need another shape; one part asked about does not.
    return {
      score,
      problems: only
        ? [`Only section ${only} was to change, so give back the same ${all} sections.`]
        : [],
    };
  const length = before.sections.reduce((sum, s) => sum + s.seconds, 0);
  if (!only && seconds !== null && seconds !== length) return { score, problems: [] };
  const { voice } = score;
  const newWords = reworded(asked);
  return {
    score: {
      ...score,
      key: before.key,
      tempo: before.tempo,
      sections: score.sections.map((s, i) => {
        const was = before.sections[i];
        // What is said of a part that sings does not suit one that no longer does, nor another voice.
        const suits =
          was && was.words.length > 0 === s.words.length > 0 && !(voice && hearsOther(was, voice));
        if (!was || i === only - 1 || (newWords && !suits)) return s;
        return newWords ? { ...was, words: s.words } : was;
      }),
    },
    problems: [],
  };
}

/**
 * The parts a request is about where the score already says what it asks: the one it was pointed at, or
 * those whose lyrics it quotes. It is the recording that is wrong, so they are recorded again.
 */
function meantBy(note: string, score: Score): number[] {
  const only = Number(ONLY.exec(note)?.[1] ?? 0);
  if (only) return score.sections[only - 1] ? [only - 1] : [];
  const said = ` ${plain(note)} `;
  const quoted = (text: string) =>
    plain(text).split(" ").length > 2 && said.includes(` ${plain(text)} `);
  return score.sections.flatMap((s, i) =>
    quoted(s.words.join(" ")) || s.words.some(quoted) ? [i] : [],
  );
}

/**
 * A score written again, with the parts already waiting to be recorded again still waiting, from where
 * they were to be, and each still played like the part it followed; and where it came back as it was, the parts that were meant asked for again.
 */
export function askedAgain(score: Score, { before, note }: Asked, now = Date.now()): Score {
  if (!before || score.sections.length !== before.sections.length) return score;
  const sections = score.sections.map((s, i) => {
    const { again, kept, follows } = before.sections[i] ?? {};
    return {
      ...s,
      ...(again ? { again, ...(kept ? { kept } : {}) } : {}),
      ...(follows === undefined ? {} : { follows }),
    };
  });
  const kept = { ...score, sections };
  if (!note || changedParts(before, kept)?.length !== 0) return kept;
  const meant = meantBy(note, before);
  return {
    ...kept,
    sections: sections.map((s, i) => (meant.includes(i) ? { ...s, again: now } : s)),
  };
}

/** How long it is to be: what a person set, or as long as the piece itself asks. */
const lengthText = (a: Asked) =>
  a.seconds !== null
    ? `The seconds come to ${a.seconds} in all.`
    : `How long it runs is yours to settle, 30 to 600 seconds in all: any length the team asks for, and otherwise what its words, its verses and its shape need, neither stretched nor cut short. ${
        a.before
          ? "Written again, it stays near the length it has unless what is asked for changes that."
          : `A piece usually runs near ${USUAL_SECONDS}.`
      }`;

/** The whole of what Claude is asked for a score. */
export function scorePrompt(instructions: string, a: Asked): string {
  const changed = a.sung && reworded(a);
  const parts = [
    instructions,
    a.sound === FREESTYLE ? freeText(a) : soundText(a.sound, a.sung),
    a.sound !== FREESTYLE && typed(a)
      ? `The team's own words for this piece, to be followed where they part from the sound:\n${a.said.trim()}`
      : "",
    a.sung && a.voice
      ? `Who sings: ${SINGERS[a.voice]}${
          a.voice === "both" || !a.alone
            ? ""
            : ", and no other: not as the lead, behind it or in harmony. A section that says otherwise is written again"
        }.`
      : "",
    `The piece\nTitle: ${a.title}\n${line("Brief", a.brief)}${
      a.passage ? `The verses it begins from:\n${a.passage}\n` : ""
    }${
      a.sung && a.words
        ? `The words to be sung, given by the team. Sing every line as it is written, in this order, ${
            changed && a.before
              ? "as many times as it is written and no more"
              : "and repeat them as the piece needs"
          }; add no other words. A blank line parts one verse from the next, and a line in brackets names a part and is not sung${
            a.note && !changed ? ", unless what is asked for this time changes them" : ""
          }:\n${a.words}\n`
        : ""
    }`,
  ];
  if (a.learned.length) {
    parts.push(
      `What came of earlier takes${a.sound === FREESTYLE ? "" : " in this sound"}\n${a.learned.map((l) => `- ${l}`).join("\n")}`,
    );
  }
  // Written again, a piece is already its own.
  if (a.others.length && !a.before) {
    parts.push(
      `Already made in this sound\n${a.others.map((l) => `- ${l}`).join("\n")}\nThis one shares their sound and nothing else. Give it another key, another pace within the tempo, another lead or another way of playing it, another melody and another way in, so that no one hearing two of them would take one for the other.`,
    );
  }
  if (a.before) {
    const { score, emptied } = changed
      ? without(a.words, a.before)
      : { score: a.before, emptied: [] };
    parts.push(
      `The score as it stands, to be written again\n${JSON.stringify(score, (key, value) => (key === "again" ? undefined : value))}${
        emptied.length
          ? `\nLines no longer in the lyrics are taken out of it, from section ${emptied.join(", ")}. Put the words given in their place, and leave no such section without words unless the lyrics are shorter now.`
          : ""
      }`,
    );
  }
  if (a.note) parts.push(`This time, also: ${a.note}`);
  if (a.before && (a.note || a.words || a.alone)) {
    parts.push(
      "It is the same piece, changed, and what is the same is kept as it was recorded. Where what is asked for touches only part of it, keep the key, the tempo and the number of sections, and give every other section back exactly as it stands, word for word and as long as it was. Where only the words to be sung differ from those in the score, change nothing but words: put them into the sections that sing, as their verses fall, and leave every section's sound and seconds as they stand. Where only who sings differs, change only what the sung sections say of the voice. Change as few sections as what is asked for needs: where it names a part or a moment, that one alone, and never improve in passing what no one asked about, since every section that reads differently is recorded again. Change the whole only where the whole is asked for, as with another preset, another length or a voice where there was none.",
    );
  }
  // What is asked for this time may be the voice itself, or its silence.
  const stands = a.sung ? "The piece is sung." : "The piece is not sung.";
  parts.push(
    `The reply is the score as JSON. sung: ${
      a.note
        ? `${stands} That gives way to what is asked for this time: true where it asks for a voice, words, lyrics, singing or a chant, false where it asks for none, and otherwise as it stands. Where it is true, at least one section has words`
        : `${a.sung}`
    }. voice: ${
      a.sung && a.voice && !a.note
        ? `"${a.voice}"`
        : `who sings, "female", "male" or "both", as the team asks and otherwise as suits the words${
            a.voice ? `; it stands as "${a.voice}" unless this time asks for another` : ""
          }; "none" where nothing is sung`
    }. idea: one or two plain sentences telling the team how it will sound from its start to its end, in words anyone would use: no keys, chords, note names or other terms of music. key: such as "D minor". tempo: a whole number. sections: 3 to 12 in order, each named plainly for its place, such as Intro, Verse 1, Chorus, Break, Bridge or Outro, its seconds (3 to 120), its sound (3 to 8 short phrases, each under 200 characters, the first of them what is new since the section before, with no label), its words (${
      a.sung || a.note
        ? "one string a line, empty where nothing is sung"
        : "always empty: this piece is not sung"
    }) and its verses (${
      a.passage ? 'the keys it came from, such as "12:4" or "12:4-6"' : "empty"
    }). ${lengthText(a)}`,
  );
  return parts
    .map((p) => p.trim())
    .filter(Boolean)
    .join("\n\n");
}

const request = (prompt: string, schema: unknown) => ({
  model: WRITER,
  max_tokens: MAX_TOKENS,
  thinking: { type: "adaptive" },
  output_config: { effort: "medium", format: { type: "json_schema", schema } },
  messages: [{ role: "user", content: prompt }],
});

/** Whether what is asked for speaks of who sings. */
const VOICED =
  /\b(?:voices?|vocals?|vocalists?|sing\w*|sung|female|male|wom[ae]n|m[ae]n|girls?|boys?|duet|choir)\b/iu;

/** A score, asked for once more with what was wrong if the first does not hold. */
export async function writeScore(
  instructions: string,
  asked: Asked,
  tally: Tally,
  claude: AskClaude = ask,
): Promise<Score> {
  const prompt = scorePrompt(instructions, asked);
  let problems: string[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const again = problems.length
      ? `\n\nA first reply did not hold, so mind this: ${problems.join(" ")}`
      : "";
    const answer = await claude(request(prompt + again, SCORE), tally);
    if (answer.stop === "max_tokens") {
      problems = ["The reply ran past its length."];
      continue;
    }
    const reply = readJson(answer.text);
    const sung = asked.note ? sungIn(reply, asked.sung) : asked.sung;
    // Who sings may be what is asked for this time, unless it says nothing of a voice.
    const voice = asked.note && VOICED.test(asked.note) ? null : asked.voice;
    const read = readScore(reply, { ...asked, sung, voice });
    const kept = keptIn(read.score, asked);
    read.score = kept.score;
    read.problems.push(...kept.problems);
    // What is asked for this time may be other words, but not where a person has just written them.
    const held = sung && asked.words && (!asked.note || reworded(asked)) && !read.problems.length;
    if (held) {
      read.problems.push(
        ...unsungIn(asked.words, read.score).map(
          (l) => `"${l}" is to be sung as it is written, in its place, and is not.`,
        ),
        ...addedIn(asked.words, read.score).map((l) => `"${l}" is sung and is not in the lyrics.`),
      );
      // The lyrics of a piece already written are the whole of them, its repeats among them.
      if (
        !read.problems.length &&
        asked.before &&
        reworded(asked) &&
        reworded({ words: asked.words, before: read.score })
      )
        read.problems.push("The lyrics are sung more times than they are written.");
    }
    if (!read.problems.length) return askedAgain(read.score, asked);
    problems = read.problems;
  }
  throw new Error(`The score did not hold: ${problems.join(" ")}`);
}

const SOUND_DRAFT = {
  type: "object",
  additionalProperties: false,
  required: ["description", "wanted", "refused", "tempo_low", "tempo_high", "look"],
  properties: {
    description: { type: "string" },
    wanted: strings,
    refused: strings,
    tempo_low: { type: "integer" },
    tempo_high: { type: "integer" },
    look: { type: "string" },
  },
};

/** A sound drafted from whose work it follows, as traits a music model can follow without the name. */
export async function draftSound(
  instructions: string,
  { sound, note, learned }: { sound: Sound; note: string; learned: string[] },
  tally: Tally,
  claude: AskClaude = ask,
): Promise<SoundDraft> {
  const prompt = [
    instructions,
    soundText(sound).trim(),
    learned.length
      ? `What came of its samples, the newest first\n${learned.map((l) => `- ${l}`).join("\n")}`
      : "",
    note ? `What to change this time: ${note}` : "",
    `The reply is the sound as JSON. description: two or three sentences for the team. wanted: 5 to 10 short phrases in English, the first ${CORE} heard in every section of every piece and so true of a bare one and a full one alike, the rest brought in and taken out as a piece moves. refused: 3 to 8 short phrases. tempo_low and tempo_high: whole numbers from 30 to 220. look: a sentence or two on its covers' palette, light and materials.`,
  ]
    .filter(Boolean)
    .join("\n\n");
  let problems: string[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const again = problems.length
      ? `\n\nA first reply did not hold, so mind this: ${problems.join(" ")}`
      : "";
    const answer = await claude(request(prompt + again, SOUND_DRAFT), tally);
    const read = readSound(readJson(answer.text), sound);
    if (!read.problems.length) return read.sound;
    problems = read.problems;
  }
  throw new Error(`The preset did not hold: ${problems.join(" ")}`);
}

/** A line someone typed, and what is settled already. */
export interface Line {
  said: string;
  /** Whose work its sound follows, which what is read of it never names; empty where it has none. */
  follows: Named;
  from: string | null;
  to: string | null;
  sung: boolean | null;
  /** What is to be sung, word for word, where a person said. */
  words: string;
}

/** What a line was read as; finish_music_job keeps only what was left open. */
export interface LineRead {
  title: string;
  slug: string;
  from: string | null;
  to: string | null;
  sung: boolean;
  brief: string;
}

const VERSE = /^\d{1,3}:\d{1,3}$/u;

/** A typed line read into a track, asked for once more with what was wrong if it does not hold. */
export async function readLine(
  instructions: string,
  given: Line,
  holds: (from: string, to: string) => Promise<boolean>,
  tally: Tally,
  claude: AskClaude = ask,
): Promise<LineRead> {
  const settled = [
    given.from &&
      `It is from ${given.from === given.to ? given.from : `${given.from} to ${given.to}`}.`,
    given.sung !== null && (given.sung ? "It is sung." : "It is not sung."),
    given.sung && given.words && `These are its words, sung as they are:\n${given.words}`,
  ].filter(Boolean);
  const prompt = [
    instructions,
    `The line\n${given.said}`,
    settled.length ? `Settled already\n${settled.join(" ")}` : "",
    'The reply is the track as JSON. from and to: verse keys such as "12:15", both empty where it begins from no verses.',
  ]
    .filter(Boolean)
    .join("\n\n");
  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["title", "from", "to", "sung", "brief"],
    properties: {
      title: { type: "string" },
      from: { type: "string" },
      to: { type: "string" },
      sung: { type: "boolean" },
      brief: { type: "string" },
    },
  };
  let problems: string[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const again = problems.length
      ? `\n\nA first reply did not hold, so mind this: ${problems.join(" ")}`
      : "";
    const answer = await claude(request(prompt + again, schema), tally);
    const v = readJson(answer.text) as Record<string, unknown>;
    const said = (key: string) => String(v[key] ?? "").trim();
    const from = given.from ?? (VERSE.test(said("from")) ? said("from") : null);
    const to = given.from ? given.to : from && VERSE.test(said("to")) ? said("to") : from;
    problems = [];
    if (!said("title")) problems.push("There is no title.");
    if (!said("brief")) problems.push("There is no brief.");
    // Listeners read the title, and a cover is drawn from the brief.
    for (const name of namesIn(`${said("title")}\n${said("brief")}`, given.follows)) {
      problems.push(`It names "${name}"; leave the name out.`);
    }
    if (from && to && !(await holds(from, to))) {
      problems.push(`${from} to ${to} is not a passage of the Quran, first verse to last.`);
    }
    if (problems.length) continue;
    const title = said("title").slice(0, 120);
    return {
      title,
      slug: slug(title, 80) || "track",
      from,
      to,
      sung: given.sung ?? v.sung === true,
      brief: said("brief").slice(0, 2000),
    };
  }
  throw new Error(`The line could not be read: ${problems.join(" ")}`);
}
