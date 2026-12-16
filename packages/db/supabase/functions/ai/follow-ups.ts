// What a reader might ask next, written by the quick model once a chat's answer is done, from the
// question and the answer, as the `follow-ups` prompt says. Sent to a stream after `done` as a
// `followups` line; a client that does not know the line passes it by. It never fails an answer:
// a refusal, a lost reply or a reply that reads as no questions offers none.

import { warn } from "../_shared/log.ts";
import { inert } from "./citations.ts";
import { claude, Spending } from "./claude.ts";
import { fastModel } from "./models.ts";
import { loadPrompts, promptsNow } from "./prompts.ts";

/** How many questions are offered. */
const MOST = 3;
/** The longest question kept, in characters: a chip, not a paragraph. */
const LONGEST = 110;
/** Room for three short questions; a reply that runs past it is cut and read for what it has. */
const MAX_TOKENS = 160;
/** How long the questions may take: past it, the reader has moved on. */
const WITHIN_MS = 12_000;
/** The most of an answer read, in characters; the questions turn on what it opens with. */
const ANSWER_CHARS = 6_000;

/** A source's number as an answer carries it: superscript digits after a claim, a gap between two. */
const NOTE_MARKS =
  /[\u2070\u00B9\u00B2\u00B3\u2074-\u2079]+(?:[\s\u2009\u200A\u202F]*[\u2070\u00B9\u00B2\u00B3\u2074-\u2079]+)*/g;
/** A question that turns on a footnote, the translation's or an answer's own numbered source. */
const FOOTNOTE = /\bfoot\s?notes?\b/i;

/**
 * An answer as the quick model reads it: without its sources' numbers, which it took for
 * footnotes to ask about ("What does footnote 1 say").
 */
export const withoutNotes = (answer: string) => answer.replace(NOTE_MARKS, "");

/**
 * The questions in a reply, one a line: numbering, bullets and quotes taken off, a line that is
 * not a question or runs long dropped, none twice, three at most. One about a footnote is dropped
 * unless the reader's own `question` was: the prompt asks for none, and this holds it to that.
 */
export function readFollowUps(reply: string, question = ""): string[] {
  const footnotes = FOOTNOTE.test(question);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of reply.split("\n")) {
    const line = raw
      .trim()
      .replace(/^(?:[-*•]|\d+[.)])\s*/, "")
      .replace(/^["“]|["”]$/g, "")
      .trim();
    if (!line.endsWith("?") || line.length > LONGEST || /[\u2013\u2014<>]/.test(line)) continue;
    const key = line.toLowerCase();
    if (seen.has(key) || (!footnotes && FOOTNOTE.test(line))) continue;
    seen.add(key);
    out.push(line);
    if (out.length === MOST) break;
  }
  return out;
}

/**
 * Up to three questions to ask after an answer, or none. Its cost is reserved against the
 * answers' daily ceiling and settled as an answer's is.
 */
export async function followUpsFor(
  question: string,
  answer: string,
  signal: AbortSignal,
): Promise<string[]> {
  if (!answer.trim()) return [];
  const within = AbortSignal.any([signal, AbortSignal.timeout(WITHIN_MS)]);
  const spending = new Spending("answers");
  try {
    await loadPrompts(within);
    const request = {
      model: fastModel(),
      max_tokens: MAX_TOKENS,
      system: promptsNow()["follow-ups"],
      messages: [
        {
          role: "user",
          content: `<question>${inert(question)}</question>\n<answer>${inert(withoutNotes(answer).slice(0, ANSWER_CHARS))}</answer>`,
        },
      ],
    };
    const reply = await claude(request, within, { spending, caller: signal });
    if (reply.stop_reason === "refusal") return [];
    return readFollowUps(
      reply.content
        .filter((c): c is { type: "text"; text: string } => c.type === "text")
        .map((c) => c.text)
        .join(""),
      question,
    );
  } catch (error) {
    if (!signal.aborted) warn("ai follow-ups", error);
    return [];
  } finally {
    // At nothing when no reply was owed for; a reply already settled is left as it was.
    spending.settle();
  }
}
