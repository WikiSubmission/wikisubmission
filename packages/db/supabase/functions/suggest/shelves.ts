// What the shelves are: the sizes, the slot for every card, and every word the model is given
// (RULES and the brief), beside the version that records them. Change a shelf here; the worker
// beside this file does not care what is on them.

import type { ShelfKind, ShelfSection } from "../_shared/contract/index.ts";
import { openaiModel } from "../_shared/models.ts";
import { VERSE_LENGTH } from "./text.ts";

export const MODEL = openaiModel();
/**
 * Which words a run was made with, recorded on its row so a batch can be traced to them. Bump it
 * whenever RULES or the brief changes. "1" was the brief alone; "2" added the read-back of every
 * passage against its subject; "3" added the questions shelf; "4" asked for the Quran's own
 * English words, Submission and Submitters, and refused a card that says otherwise; "5" asked for
 * many more questions, spread across the book, its practice and belief; "6" stopped asking for a
 * theme's or a prophet's passages, which its topic holds, and for a figure; "7" named the prophets'
 * shelf figures, since some are messengers; "8" held the day's verse to a length that keeps its
 * card's row even.
 */
export const PROMPT_VERSION = "8";
export const MAX_TITLE = 28;
export const MAX_NOTE = 90;
/** A question card's title is the question, as the chat is first asked it. */
export const MAX_QUESTION = 80;
/**
 * How many questions a run asks for: enough that the chat's openings, the home page and the Ask
 * row each show a wide spread, and a reader seldom sees the same few twice.
 */
export const QUESTIONS = 24;
/** How long one model call may take, and how long the whole run may take. */
export const MODEL_TIMEOUT_MS = 90_000;
export const RUN_DEADLINE_MS = 240_000;
export type Section = ShelfSection;
export type Kind = ShelfKind;

/** Every slot a batch must fill, with the section and kind each one takes. */
export const SLOTS: ReadonlyArray<{ slot: string; section: Section; kind: Kind }> = [
  { slot: "today", section: "today", kind: "verse" },
  ...Array.from({ length: 6 }, (_, i) => ({
    slot: `theme-${i + 1}`,
    section: "themes" as const,
    kind: "search" as const,
  })),
  ...Array.from({ length: 10 }, (_, i) => ({
    slot: `figure-${i + 1}`,
    section: "figures" as const,
    kind: "search" as const,
  })),
  ...Array.from({ length: QUESTIONS }, (_, i) => ({
    slot: `question-${i + 1}`,
    section: "questions" as const,
    kind: "question" as const,
  })),
  ...Array.from({ length: 3 }, (_, i) => ({
    slot: `appendix-${i + 1}`,
    section: "appendices" as const,
    kind: "appendix" as const,
  })),
];
export const BATCH_SIZE = SLOTS.length;

/**
 * What the model is asked for, with the themes and figures it may choose from: those whose topic
 * holds passages, by title.
 */
export const brief = (themes: string[], figures: string[]) => `Fill these shelves, in this order:
- today: exactly 1 card, kind verse, slot "today". A verse worth reading today, complete in itself, ${VERSE_LENGTH}; title "Verse of the day"; note empty.
- themes: exactly 6 cards, kind search, slots "theme-1" to "theme-6". Pick 6 different titles from this list and use them exactly: ${themes.join(", ")}. note says what the reader will find on that theme; chapter, verse and appendix null.
- figures: exactly 10 cards, kind search, slots "figure-1" to "figure-10", the prophets and messengers. Pick 10 different names from this list and use them exactly: ${figures.join(", ")}. note says what that figure's story holds; chapter, verse and appendix null.
- questions: exactly ${QUESTIONS} cards, kind question, slots "question-1" to "question-${QUESTIONS}". ${QUESTIONS} different questions a reader might ask the assistant, each one the reader's own words ending with a question mark, under ${MAX_QUESTION} characters, answerable from the Quran and Dr. Khalifa's work. Spread them wide, no two on the same subject: the practices (the Contact Prayers, fasting, Hajj, zakat), the prophets' stories, single verses, the mathematical miracle and the number 19, God and the hereafter, belief and idol worship, daily life and ethics, family and justice, the scripture's history and preservation, and the questions a newcomer brings; some short, some specific; title is the question; note empty; chapter, verse and appendix null.
- appendices: exactly 3 cards, kind appendix, slots "appendix-1" to "appendix-3", three different appendices. Appendices that explain the book's structure, message, or practice; title is a short heading; note says why.`;

/** The standing rules of a shelves turn. The suras and appendices follow them, read from the tables. */
export const RULES = [
  "You curate the front page of Quran: The Final Testament, translated by Rashad Khalifa, the way a music app curates its browse tab: a few shelves of cards.",
  "Return only what the schema asks for. Keys must be real: chapter 1 to 114, verse within the sura.",
  `Titles are under ${MAX_TITLE} characters, except a question's, which is the question. Notes are one plain sentence fragment under ${MAX_NOTE} characters. No exclamation marks, no dashes, no quotation marks.`,
  "Use the translation's own English words: the religion is Submission and its people are Submitters. Never write Islam, Islamic, Muslim or Muslims.",
].join("\n");
