/** The assistant as the site names it: the chat's title, the dock's prompt, what wrote an answer. */
export const ASSISTANT = "SubmissionAI";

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

/**
 * A chat about one verse's first question, as sent and as its bubble shows it, where the question
 * does not name the verse itself, so the answer knows what "this" is.
 */
export const aboutVerse = (key: string, question: string) => `About verse ${key}: ${question}`;

/**
 * What the chat offers to ask next beneath its last answer, from the answer itself: a verse it
 * cites, an appendix it draws on, then the standing ones. The app offers the same.
 */
export const FOLLOW_UPS = {
  verse: (key: string) => `Explain verse ${key}.`,
  appendix: (n: number) => `What does Appendix ${n} say?`,
  more: "Tell me more.",
  simpler: "Explain it more simply.",
  support: "Which verses support this?",
  /** Names the row of them, for assistive technology. */
  label: "Follow-up questions",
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

/** Said beneath the star once an answer has been on its way a while: it is still coming. */
export const STILL_WORKING = "Still working. Some answers take a minute.";

/** What Fast off costs, beside the switch and in the chat's note while it is off. */
export const DEEPER_COST = "Deeper answers can take longer, and a day allows only a few.";

/** The chat's note while Fast is off: plainly what is on for a member, and that a guest has no deeper answers. */
export const FAST_OFF = {
  member: "Deeper answers are turned on, and can take longer.",
  guest: "Fast is off. Deeper answers need an account, so yours stay fast.",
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

/**
 * Said beside the star while an answer is on its way, a new one each pass after the first, which
 * the star makes alone. Plain and warm, about the answer being thought through and written, never
 * naming a source or a step (a footnote read, the library searched), which reads as a claim about
 * where an answer comes from. The app says the same.
 */
export const ANSWERING = [
  "Reflecting",
  "Thinking it through",
  "Gathering thoughts",
  "Considering carefully",
  "Weighing it up",
  "Taking a closer look",
  "Following the thread",
  "Connecting the ideas",
  "Turning it over",
  "Reading carefully",
  "Sorting it out",
  "Taking it step by step",
  "Finding the heart of it",
  "Bringing it together",
  "Laying it out",
  "Shaping an answer",
  "Choosing the clearest words",
  "Measuring each word",
  "Putting it into words",
  "Keeping it simple",
  "Making it clear",
  "Checking the details",
  "Getting it right",
  "Counting to nineteen",
  "One moment",
] as const;

/** Said in their place once a wait runs long, so it reads as still going rather than stuck. */
export const ANSWERING_LONG = [
  "Still working on it",
  "Taking a little longer",
  "Still putting it together",
  "Thanks for waiting",
] as const;
