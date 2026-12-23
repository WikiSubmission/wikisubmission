/** The assistant as the site names it: the chat's title, the dock's prompt, what wrote an answer. */
export const ASSISTANT = "SubmissionAI";

/**
 * Over a topic's statements, which SubmissionAI draws from the works: whose words they are, and the
 * verse to read them by, as the communities' notice has it (`COMMUNITIES_NOTICE`). Said once at the
 * head of the list, never under a statement, and not in the chat or on a written overview, which
 * carry no such line. The apps say it in the same words.
 */
export const AI_CAVEAT = `Statements by ${ASSISTANT}, not the works' own words. Verify for yourself (17:36).`;

/**
 * What hands words to the chat: the option a question typed into search offers, and the door to
 * the chat on the empty search page.
 */
export const ASK_ACTION = `Ask ${ASSISTANT}`;

/** The dock's prompt while the chat is open: short enough for a phone's dock, and the chat's own opening words. */
export const MESSAGE_PROMPT = "Ask anything";

/**
 * The dock's prompt and the chat's opening words for a conversation begun about one work (Ask on
 * a work's page) or one verse (Ask on a verse), as the app says them: "Ask about Quran, Hadith,
 * and Islam", "Ask about 79:18".
 */
export const askAbout = (title: string) => `Ask about ${title}`;

/**
 * The questions a chat about one verse opens with (Ask on a verse), in this order, in place of the
 * day's. The app offers the same.
 */
export const verseOpenings = (key: string) => [
  FOLLOW_UPS.verse(key),
  `What is the context of verse ${key}?`,
  `Which verses relate to ${key}?`,
  `How does ${key} apply today?`,
];

/** A sura as a chat names it, beside a verse's key: "Sura 78". */
export const suraSubject = (n: number) => `Sura ${n}`;

/** A verse as a chat's attachment names it: "Verse 79:18". */
export const verseSubject = (key: string) => `Verse ${key}`;

/** The attachment's dismiss, as a screen reader hears it: "Remove Sura 78". */
export const removeSubject = (name: string) => `Remove ${name}`;

/**
 * The questions a chat about one sura opens with (Ask in a sura's menu), in this order, in place
 * of the day's. The app offers the same.
 */
export const suraOpenings = (n: number) => [
  `Summarize sura ${n}.`,
  `What are the main themes of sura ${n}?`,
  `What is the context of sura ${n}?`,
  `How does sura ${n} apply today?`,
];

/**
 * A chat about one sura's first question as sent, where the question does not name the sura
 * itself. Its bubble shows the question alone, the sura riding as its attachment (`splitAbout`).
 */
export const aboutSura = (n: number, question: string) => `About sura ${n}: ${question}`;

/**
 * A chat about one verse's first question as sent, where the question does not name the verse
 * itself, so the answer knows what "this" is. Its bubble shows the question alone, the verse
 * riding as its attachment (`splitAbout`).
 */
export const aboutVerse = (key: string, question: string) => `About verse ${key}: ${question}`;

/**
 * What the chat offers to ask next: the question that leads a verse chat's openings, and the label
 * over the questions the service writes beneath the last answer. The app says the same.
 */
export const FOLLOW_UPS = {
  verse: (key: string) => `Explain verse ${key}.`,
  label: "Related",
} as const;

/** The dock's prompt once the chat has an answer: the next message carries the conversation on. */
export const FOLLOW_UP_PROMPT = "Ask a follow-up";

/** The dock's prompt while an answer is on its way, and what a screen reader hears of the wait. */
export const ANSWERING_PROMPT = "Writing an answer";

/**
 * Said to a screen reader in place of the wait when Enter was pressed during it: the message stays
 * in the field and goes once the answer is in.
 */
export const HELD_PROMPT = "Writing an answer. Your message goes once it is in";

/** Said beneath the typing indicator once an answer has been on its way a while: it is still coming. */
export const STILL_WORKING = "Still working. Some answers take a minute.";

/** How deep the next answer goes, as the app's mode menu names it. */
export const ANSWER_MODE = {
  label: "Answer mode",
  fast: "Fast",
  fastNote: "Quick answers",
  deeper: "Deeper",
  deeperNote: "Reads more before it answers, slower",
  left: (n: number) =>
    n === 0 ? "No deeper answers left today" : `${n} deeper answers left today`,
} as const;

/** An answer that failed partway: the words written so far stand above this. */
export const CUT_SHORT = "Cut short";

/** An answer the reader stopped partway: the words written so far stand above this. */
export const STOPPED = "Stopped";

/**
 * A question the model declined: asking it again is declined again, so nothing offers to. The app
 * says the same.
 */
export const DECLINED = `${ASSISTANT} does not answer that.`;

/** An answer that ended before its first words, as a notice of its own. The app says the same. */
export const UNWRITTEN = "The answer ended before it was written.";
export const STOPPED_EARLY = "Stopped before the answer began.";

/** Openings for a chat, shown where nothing has been said yet. */
/**
 * The questions a chat about one work opens with (Ask on a work's page): any work answers them,
 * where the day's questions are about the whole of the library. The app offers the same.
 */
export const WORK_OPENINGS = [
  "Summarize it",
  "Its main points",
  "The verses it cites",
  "Who wrote it",
  "Explain it simply",
  "What it argues",
  "Its strongest evidence",
  "Words it explains",
  "What it asks of the reader",
  "How it ties to the Quran",
];

export const CHAT_EXAMPLES = [
  "Why was the Quran revealed in Arabic?",
  "What does the Quran say about intercession?",
  "How should the Contact Prayers be observed?",
];
