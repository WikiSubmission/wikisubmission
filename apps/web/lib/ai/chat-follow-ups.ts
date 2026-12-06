import type { AiSource } from "@ws/db/contract";
import { aboutVerse, FOLLOW_UPS } from "../../content/assistant.ts";

/** The most follow-up questions offered beneath an answer. */
const MOST = 3;
/** The most of them that ask about a verse the answer cites. */
const MOST_VERSES = 2;

/** Whether words name a verse key ("79:18" in "Is 79:18 literal?"), not a longer number around it. */
export const namesVerse = (text: string, key: string) =>
  new RegExp(`(^|[^\\d:])${key.replace(":", "\\:")}(?![\\d:])`).test(text);

/**
 * A chat about one verse's first question as it is sent: led by the verse where it does not name
 * it, so the answer knows what "this" is.
 */
export const aboutVerseQuestion = (key: string, question: string) =>
  namesVerse(question, key) ? question : aboutVerse(key, question);

/**
 * What to ask next beneath an answer, read from the answer's own sources with no call of its own:
 * each verse it cites (a verse, not a verse's footnote), in order, up to two, leaving out the verse
 * the chat is about; then one appendix it draws on; then the standing questions to make three,
 * "Which verses support this?" only where the answer cited no verse.
 */
export function followUps(sources: readonly AiSource[] | undefined, about = ""): string[] {
  const verses: string[] = [];
  let cited = false;
  let appendix: number | null = null;
  for (const s of sources ?? []) {
    if (s.kind === "verse" && !s.note) {
      cited = true;
      const key = `${s.chapter}:${s.verse}`;
      if (key !== about && !verses.includes(key)) verses.push(key);
    } else if (s.kind === "appendix" && appendix === null) appendix = s.number;
  }
  const out = verses.slice(0, MOST_VERSES).map(FOLLOW_UPS.verse);
  if (appendix !== null) out.push(FOLLOW_UPS.appendix(appendix));
  const standing = [FOLLOW_UPS.more, FOLLOW_UPS.simpler, ...(cited ? [] : [FOLLOW_UPS.support])];
  for (const q of standing) if (out.length < MOST) out.push(q);
  return out;
}
