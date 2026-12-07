import { aboutSura, aboutVerse } from "../../content/assistant.ts";

/** Whether words name a verse key ("79:18" in "Is 79:18 literal?"), not a longer number around it. */
export const namesVerse = (text: string, key: string) =>
  new RegExp(`(^|[^\\d:])${key.replace(":", "\\:")}(?![\\d:])`).test(text);

/**
 * A chat about one verse's first question as it is sent: led by the verse where it does not name
 * it, so the answer knows what "this" is.
 */
export const aboutVerseQuestion = (key: string, question: string) =>
  namesVerse(question, key) ? question : aboutVerse(key, question);

/** Whether words name a sura by its number ("sura 78" in "Is sura 78 about the Day?"). */
export const namesSura = (text: string, n: number) =>
  new RegExp(`\\bsura\\s+${n}(?![\\d:])`, "i").test(text);

/** A chat about one sura's first question as it is sent: led by the sura where it does not name it. */
export const aboutSuraQuestion = (n: number, question: string) =>
  namesSura(question, n) ? question : aboutSura(n, question);
