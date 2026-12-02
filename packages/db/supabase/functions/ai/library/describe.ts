// The line about a work (library_works.description): two or three sentences Opus writes from the
// start of the work's text, for the work's page and its card. Two callers: the writer that goes
// through the Library (`pnpm db ai:write descriptions`, write/descriptions.ts, in batches), and
// the hourly run, which writes a new post's line as it imports the post (new-works.ts), so a post
// is never on its shelf without one. The prompt, the request and what counts as a fit line are
// kept here once so both write the same kind of line.

import { ask, readJson, type Tally, WRITER } from "../write/common.ts";

/** The most of a work's text a request reads, in characters. */
export const TEXT_CHARS = 60000;

/** A work as the describer reads it. */
export interface Described {
  id: string;
  title: string;
  author: string;
  format: string;
  shelf: string;
  text: string;
}

export const PROMPT = `You write the line about a work in WikiSubmission's Library: the works of Dr. Rashad Khalifa and the community around his translation of the Quran. It heads the work's page and its card on the shelf, so a reader knows what the work is before opening it.

Write two or three sentences, at most 70 words in all, in plain American English, present tense, about what the work covers: its subjects, in the order they carry weight, and anything a reader would want to know to choose it (a question it answers, an event it responds to). Keep Dr. Khalifa's own terms (God, the Quran, submission, the contact prayer, the messenger of the covenant). Do not begin with "This recording", "This book", "In this" or the title; begin with the subject. No dashes of any kind, no exclamation marks, no quotation marks, no praise, nothing about the recording's quality or length, and nothing the text does not say. For a recording, [MUSIC] and the like are not content. Answer with JSON: {"description": "..."}.`;

const SCHEMA = {
  type: "object",
  properties: { description: { type: "string" } },
  required: ["description"],
  additionalProperties: false,
};

const request = (w: Described) =>
  `Title: ${w.title}\nBy: ${
    w.author || "not credited"
  }\nKind: ${w.format}\nShelf: ${w.shelf}\n\nThe text, from its start:\n${w.text}`;

/** The request for a work's line, as the Messages API and the Batch API take it. */
export function params(w: Described) {
  return {
    model: WRITER,
    max_tokens: 600,
    system: PROMPT,
    messages: [{ role: "user", content: request(w) }],
    output_config: { format: { type: "json_schema", schema: SCHEMA } },
  };
}

/** A description as it is kept: one line, no dashes, within the column's room; null when unfit. */
export function keep(text: string): string | null {
  const d = text
    .replace(/\s*[\u2014\u2013]\s*/g, ", ")
    .replace(/[!]/g, ".")
    .replace(/\s+/g, " ")
    .trim();
  if (d.length < 40 || d.length > 600) return null;
  return d;
}

/** A work's line, asked for once and kept as the column takes it; null when Claude's is unfit. */
export async function describeWork(w: Described, tally: Tally): Promise<string | null> {
  const { text } = await ask(params(w), tally);
  return keep(readJson<{ description: string }>(text).description);
}
