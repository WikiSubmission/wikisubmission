// The ai service's answers, as every task and every caller reads them.

/** Something an answer drew on, read into what it is so a client can link it. */
/**
 * A source of an answer. `footnote` is its number where the answer marks it with a superscript
 * after the claim it supports (a Library work, an appendix); a verse is cited in the text instead.
 */
export type AiSource = { work?: string; footnote?: number } & (
  | {
      kind: "verse";
      label: string;
      chapter: number;
      verse: number;
      /** The verse's footnote, which another author wrote, rather than the verse itself. */
      note?: true;
    }
  /** `block`, when known, is the block of the document the passage starts on, where a link lands. */
  | { kind: "appendix"; label: string; number: number; block?: number }
  | { kind: "introduction"; label: string; block?: number }
  /** A passage of the library that is not scripture: a minute of a recording, a page of an issue or a book, a blog post. */
  | {
      kind: "excerpt";
      work?: string;
      label: string;
      /** Where in it: "12:34", "Page 3". */
      detail: string;
      from: "recording" | "newsletter" | "file" | "book" | "post";
      url?: string;
    }
);

export interface AiAnswer {
  text: string;
  sources: AiSource[];
  /** For a task that judges its answers: whether this one is worth showing. */
  useful?: boolean;
  /** The model ran out of room. The text is what it had written; nothing keeps it. */
  truncated?: boolean;
  /**
   * The service's own mark, never sent to a reader: a passage the public may not read was among
   * those given to the model, so a saved copy of the answer is protected.
   */
  drewOnPrivate?: boolean;
  /**
   * The service's seal on a useful overview, handed back when a signed-in reader follows it up
   * (`ChatSeed`), so the saved conversation opens on it as the service's own.
   */
  seal?: string;
  /**
   * A signed-in reader's answer that could not be kept in their conversation: they have it on
   * screen, but a reload or another device will not show it. Absent when it was kept.
   */
  unsaved?: boolean;
}

/**
 * What a saved conversation opens on when its first message follows up an overview: the question
 * the overview answers, the overview, and the service's seal on a search's. A page's overview has
 * no seal; the service finds it among the stored ones.
 */
export interface ChatSeed {
  question: string;
  text: string;
  sources: AiSource[];
  seal?: string;
}

/**
 * A piece of an answer as it is written, for a reader watching a chat: more text to append, or a
 * reset when what was sent turned out not to be the answer (a note before a search).
 */
export type AnswerPart = { type: "text"; text: string } | { type: "reset" };

/** Why the service could not answer: the `error` of a refusal, which also sets its status. */
export type AiErrorKind = "input" | "auth" | "limit" | "declined" | "config" | "upstream" | "shape";

export type AiLimitReason =
  | "guest_daily"
  | "member_daily"
  | "deep_daily"
  | "busy"
  | "burst"
  /** An address has had the day's overviews written; a stored one still answers. */
  | "overview_daily"
  | "service_daily"
  | "service_budget";

/** Daily chat allowance, read from the same policy that admits a request. */
export interface AiAllowance {
  messages: number;
  deeper: number;
  messagesUsed: number;
  deeperUsed: number;
  perMinute: number;
  concurrent: number;
  resetsAt: string;
}

/** One turn of a conversation, as the chat task reads it. */
export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

/**
 * What of a conversation the chat task reads: the last `MAX_TURNS` turns, each cut at
 * `MAX_TURN_CHARS` characters. A caller that sends more only grows its body toward `MAX_BODY_BYTES`, past which every later
 * message in a long chat would be refused.
 */
export const MAX_TURNS = 8;
export const MAX_TURN_CHARS = 1500;

/**
 * The most verses one citation on a line of its own shows as cards in a chat's answer. A longer
 * run stays a link, so an answer never turns into a page of the sura.
 */
export const MAX_VERSE_CARDS = 5;

/**
 * The translations a verse's card may show, by their column on `quran_verses`, each as it is named
 * to the model. A chat says which its reader reads (`translation`), and the words the answer marks
 * on a card are copied from it. The site's and the apps' own lists are tested against this one.
 */
export const VERSE_LANGUAGES = {
  english: "English",
  turkish: "Turkish",
  french: "French",
  german: "German",
  spanish: "Spanish",
  bahasa: "Indonesian",
  swedish: "Swedish",
  russian: "Russian",
  persian: "Persian",
  urdu: "Urdu",
  bengali: "Bengali",
  tamil: "Tamil",
} as const;
export type VerseLanguage = keyof typeof VERSE_LANGUAGES;

/** The translation a request names, English where it names none we have. */
export const verseLanguageOf = (value: unknown): VerseLanguage =>
  typeof value === "string" && Object.hasOwn(VERSE_LANGUAGES, value)
    ? (value as VerseLanguage)
    : "english";

/** The largest request body the service reads, so a sender cannot make it hold a huge one. */
export const MAX_BODY_BYTES = 64 * 1024;

/**
 * A guest's chat sent to be shared carries its answers whole, since each is checked against the
 * seal made over all of it: an answer up to `MAX_ANSWER_CHARS`, which is what a saved message
 * keeps, and a body up to `MAX_SHARE_BODY_BYTES`.
 */
export const MAX_ANSWER_CHARS = 20_000;
export const MAX_SHARE_BODY_BYTES = 1024 * 1024;

/** A passage the `library` task found, as a reader sees it: public sources only, trimmed. */
export interface LibraryHit {
  /** The passage's key. */
  id: string;
  source: AiSource;
  title: string;
  body: string;
}

export interface LibraryResults {
  passages: LibraryHit[];
}
