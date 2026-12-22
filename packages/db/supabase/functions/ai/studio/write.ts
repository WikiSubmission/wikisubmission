// Claude's part of the music studio: a typed line read into a track, a score written from its genre,
// its sound and its subject, one section written again with a note, and a sound drafted from what
// inspired it. The instructions are the `music-read`, `music-score` and `music-sound` prompts, edited
// on the dashboard; the checks here and in score.ts decide what is kept.

import { slug } from "../../_shared/contract/index.ts";
import { ask, readJson, type Tally, WRITER } from "../write/common.ts";
import {
  FREESTYLE,
  problemsIn,
  readScore,
  readSection,
  readSound,
  type Score,
  type Section,
  type Sound,
  type SoundDraft,
} from "./score.ts";

/** The most one score may cost: two requests of 8,000 tokens out and a long passage in. */
export const SCORE_DOLLARS = 0.5;
const MAX_TOKENS = 8000;

/** A genre as a score is written in it; `words` is whether its music is sung. */
export interface GenreAsked {
  name: string;
  instructions: string;
  words: string;
  /** How long its music usually runs. */
  seconds: number;
}

export interface Asked {
  genre: GenreAsked;
  sound: Sound;
  title: string;
  brief: string;
  /** The line the team typed, which says how it sounds where no sound is chosen. */
  said: string;
  /** The verses it begins from, in order, with the headings above them; empty where none are. */
  passage: string;
  sung: boolean;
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
const SUNG_SECTION = {
  ...SECTION,
  required: ["sung", ...SECTION.required],
  properties: { sung: { type: "boolean" }, ...SECTION.properties },
};
const SCORE = {
  type: "object",
  additionalProperties: false,
  required: ["sung", "idea", "key", "tempo", "sections"],
  properties: {
    sung: { type: "boolean" },
    idea: { type: "string" },
    key: { type: "string" },
    tempo: { type: "integer" },
    sections: { type: "array", items: SECTION },
  },
};

const line = (name: string, value: string) => (value.trim() ? `${name}: ${value.trim()}\n` : "");

const soundText = (s: Sound) =>
  `The sound, "${s.name}"\n${line(
    "What the team has in mind (never name it in the score)",
    s.inspiration,
  )}${line("What it is", s.description)}${line(
    "In every section already, so do not repeat it",
    s.wanted.join("; "),
  )}${line(
    "Refused",
    s.refused.join("; "),
  )}Tempo: ${s.tempo_low} to ${s.tempo_high} BPM, one tempo for the piece\n${line(
    s.voice ? "The voice, where it is sung" : "The voices a piece may be sung in, one each",
    s.voice || s.voices.join("; "),
  )}`;

/** Freestyle: the team's own words stand where a sound would, and lead the genre's habits. */
const freeText = (said: string) =>
  `No sound is chosen: how it sounds is for the team's own line to say, word for word:\n${said.trim()}\nFollow every instrument, rhythm, pace, voice and mood it names, over the genre's usual way where they differ, and settle yourself only what it leaves open.\nTempo: ${FREESTYLE.tempo_low} to ${FREESTYLE.tempo_high} BPM, one tempo for the piece\n`;

/**
 * Whether what was written is sung. What the person asks for this time decides it, over how the
 * piece stood; a genre that is never or always sung refuses in words the person reads, since a
 * request quietly dropped looks like one that was never heard.
 */
function sungIn(reply: unknown, genre: GenreAsked, stood: boolean): boolean {
  const said = (reply as { sung?: unknown } | null)?.sung;
  const sung = typeof said === "boolean" ? said : stood;
  if (sung && genre.words === "none") {
    throw new Error(
      `${genre.name} is never sung, so nothing was made. File it under another genre.`,
    );
  }
  return sung;
}

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** The lines a person gave to be sung that a score leaves out or changes. */
export function unsungIn(words: string, score: Score): string[] {
  const sung = ` ${plain(score.sections.flatMap((s) => s.words).join(" "))} `;
  return words
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => plain(l) && !sung.includes(` ${plain(l)} `));
}

/** How long it is to be: what a person set, or as long as the piece itself asks. */
const lengthText = (a: Asked) =>
  a.seconds !== null
    ? `The seconds come to ${a.seconds} in all.`
    : `How long it runs is yours to settle, 30 to 600 seconds in all: any length the team asks for, and otherwise what its words, its verses and its shape need, neither stretched nor cut short. ${
        a.before
          ? "Written again, it stays near the length it has unless what is asked for changes that."
          : `This genre usually runs near ${a.genre.seconds}.`
      }`;

/** The whole of what Claude is asked for a score. */
export function scorePrompt(instructions: string, a: Asked): string {
  const parts = [
    instructions,
    `The genre, "${a.genre.name}"\n${a.genre.instructions}`,
    a.sound === FREESTYLE ? freeText(a.said) : soundText(a.sound),
    `The piece\nTitle: ${a.title}\n${line("Brief", a.brief)}${
      a.passage ? `The verses it begins from:\n${a.passage}\n` : ""
    }${
      a.sung && a.words
        ? `The words to be sung, given by the team. Sing every line as it is written, in this order, and repeat them as the piece needs; add no other words${
            a.note ? ", unless what is asked for this time changes them" : ""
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
    parts.push(`The score as it stands, to be written again\n${JSON.stringify(a.before)}`);
  }
  if (a.note) parts.push(`This time, also: ${a.note}`);
  // What is asked for this time may be the voice itself, or its silence.
  const stands = a.sung ? "The piece is sung." : "The piece is not sung.";
  parts.push(
    `The reply is the score as JSON. sung: ${
      a.note
        ? `${stands} That gives way to what is asked for this time: true where it asks for a voice, words, lyrics, singing or a chant, false where it asks for none, and otherwise as it stands. Where it is true, at least one section has words`
        : `${a.sung}`
    }. idea: one or two sentences for the team. key: such as "D minor". tempo: a whole number. sections: 3 to 12 in order, each with a name of a few words, its seconds (3 to 120), its sound (3 to 8 short phrases, each under 200 characters), its words (${
      a.sung || a.note
        ? "one string a line, empty where nothing is sung"
        : "always empty: this piece is not sung"
    }) and its verses (${
      a.passage ? 'the keys it came from, such as "12:4" or "12:4-6"' : "empty"
    }). ${lengthText(a)}`,
  );
  return parts.map((p) => p.trim()).join("\n\n");
}

const request = (prompt: string, schema: unknown) => ({
  model: WRITER,
  max_tokens: MAX_TOKENS,
  thinking: { type: "adaptive" },
  output_config: { effort: "medium", format: { type: "json_schema", schema } },
  messages: [{ role: "user", content: prompt }],
});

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
    const sung = asked.note ? sungIn(reply, asked.genre, asked.sung) : asked.sung;
    const read = readScore(reply, { ...asked, sung });
    // What is asked for this time may be other words, so only without a note are these held to.
    const unsung =
      sung && asked.words && !asked.note && !read.problems.length
        ? unsungIn(asked.words, read.score)
        : [];
    if (!read.problems.length && !unsung.length) return read.score;
    problems = [
      ...read.problems,
      ...unsung.map((l) => `"${l}" is to be sung as it is written, and is not.`),
    ];
  }
  throw new Error(`The score did not hold: ${problems.join(" ")}`);
}

/** One section written again for the note, as long as it was, the rest of the piece left as it is. */
export async function mendSection(
  instructions: string,
  {
    score,
    sound,
    at,
    note,
    genre,
  }: {
    score: Score;
    sound: Sound;
    at: number;
    note: string;
    genre: GenreAsked;
  },
  tally: Tally,
  claude: AskClaude = ask,
): Promise<Section> {
  const old = score.sections[at] as Section;
  const prompt = [
    instructions,
    sound === FREESTYLE ? "" : soundText(sound).trim(),
    `The score\n${JSON.stringify(score)}`,
    `One section is recorded again, "${old.name}" (section ${
      at + 1
    }), and must join what comes before and after it. Rewrite only that section for this note: ${note}`,
    `The reply is that section as JSON, with its name, seconds, sound, words and verses. It stays ${old.seconds} seconds. sung: ${
      old.words.length > 0
    } as it stands, true where the note asks for a voice, words or a chant, false where it asks for none. Its words are empty unless it is sung.`,
  ]
    .filter(Boolean)
    .join("\n\n");
  const answer = await claude(request(prompt, SUNG_SECTION), tally);
  const reply = readJson(answer.text);
  const section = { ...readSection(reply), seconds: old.seconds };
  const sung = sungIn(reply, genre, old.words.length > 0);
  const problems = problemsIn(section, sung);
  if (sung && !section.words.length) {
    problems.push("it is sung, and has no words.");
  }
  if (problems.length) {
    throw new Error(`The section did not hold: ${problems.join(" ")}`);
  }
  return section;
}

const SOUND_DRAFT = {
  type: "object",
  additionalProperties: false,
  required: [
    "name",
    "description",
    "wanted",
    "refused",
    "tempo_low",
    "tempo_high",
    "voices",
    "look",
  ],
  properties: {
    name: { type: "string" },
    description: { type: "string" },
    wanted: strings,
    refused: strings,
    tempo_low: { type: "integer" },
    tempo_high: { type: "integer" },
    voices: strings,
    look: { type: "string" },
  },
};

/** A sound drafted from its inspiration, as traits a music model can follow without the name. */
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
    `The reply is the sound as JSON. name: one to three plain words for what is heard, never the name of what inspired it. description: two or three sentences for the team. wanted: 5 to 10 short phrases in English heard in every section of every piece. refused: 3 to 8 short phrases. tempo_low and tempo_high: whole numbers from 30 to 220. voices: 3 or 4 a piece may be sung in, each plainly unlike the others in range, age or delivery and all of them right for the sound, written as "Low baritone: weathered, close, long phrases": one to three plain words that name it, never a singer, then how it sings. Keep those that stand unless told to change them, and add to them where there are fewer than three. look: a sentence or two on its covers' palette, light and materials.`,
  ]
    .filter(Boolean)
    .join("\n\n");
  const answer = await claude(request(prompt, SOUND_DRAFT), tally);
  const read = readSound(readJson(answer.text));
  if (read.problems.length) {
    throw new Error(`The sound did not hold: ${read.problems.join(" ")}`);
  }
  return read.sound;
}

/** What a line may be read into: the genres the studio writes in. */
export interface Choices {
  genres: Array<{
    id: string;
    name: string;
    instructions: string;
    words: string;
    passage: string;
  }>;
}

/** A line someone typed, and what is settled already. */
export interface Line {
  said: string;
  genre: string | null;
  /** The name of the sound chosen; none is never filled in, since that is a choice too. */
  sound: string | null;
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
  genre_id: string;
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
  { genres: every }: Choices,
  holds: (from: string, to: string) => Promise<boolean>,
  tally: Tally,
  claude: AskClaude = ask,
): Promise<LineRead> {
  // Asked to be sung, or not to be, it belongs to a genre that may.
  const against = given.sung === null ? null : given.sung ? "none" : "required";
  const genres = every.filter((g) => g.words !== against);
  if (!genres.length) {
    throw new Error("No genre says how the studio writes in it yet.");
  }
  const genre = every.find((g) => g.id === given.genre);
  const settled = [
    genre && `The genre is ${genre.name}.`,
    given.sound && `The sound is ${given.sound}.`,
    given.from &&
      `It is from ${given.from === given.to ? given.from : `${given.from} to ${given.to}`}.`,
    given.sung !== null && (given.sung ? "It is sung." : "It is not sung."),
    given.sung && given.words && `These are its words, sung as they are:\n${given.words}`,
  ].filter(Boolean);
  const prompt = [
    instructions,
    `The genres\n${genres
      .map(
        (g) =>
          `- ${g.name}: ${g.instructions} ${
            g.words === "none" ? "Never sung." : g.words === "required" ? "Always sung." : ""
          } ${
            g.passage === "required"
              ? "Always from verses."
              : g.passage === "none"
                ? "Never from verses."
                : ""
          }`,
      )
      .join("\n")}`,
    `The line\n${given.said}`,
    settled.length ? `Settled already\n${settled.join(" ")}` : "",
    'The reply is the track as JSON. genre: one of the names above. from and to: verse keys such as "12:15", both empty where it begins from no verses.',
  ]
    .filter(Boolean)
    .join("\n\n");
  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["title", "genre", "from", "to", "sung", "brief"],
    properties: {
      title: { type: "string" },
      genre: { type: "string", enum: genres.map((g) => g.name) },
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
    const picked = genre ?? genres.find((g) => g.name === said("genre"));
    const from = given.from ?? (VERSE.test(said("from")) ? said("from") : null);
    const to = given.from ? given.to : from && VERSE.test(said("to")) ? said("to") : from;
    problems = [];
    if (!said("title")) problems.push("There is no title.");
    if (!said("brief")) problems.push("There is no brief.");
    if (!picked) problems.push("The genre is not one of those above.");
    if (picked?.passage === "required" && !from) {
      problems.push(`${picked.name} begins from verses, and none are given.`);
    }
    if (from && to && !(await holds(from, to))) {
      problems.push(`${from} to ${to} is not a passage of the Quran, first verse to last.`);
    }
    if (problems.length || !picked) continue;
    const title = said("title").slice(0, 120);
    return {
      title,
      slug: slug(title, 80) || "track",
      genre_id: picked.id,
      from: picked.passage === "none" && !given.from ? null : from,
      to: picked.passage === "none" && !given.from ? null : to,
      sung: picked.words === "none" ? false : picked.words === "required" || v.sung === true,
      brief: said("brief").slice(0, 2000),
    };
  }
  throw new Error(`The line could not be read: ${problems.join(" ")}`);
}
