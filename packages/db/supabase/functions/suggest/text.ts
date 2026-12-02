/**
 * The religion is called Submission and its people Submitters, the Quran's own words in its
 * English translation; a card that says Islam or Muslim is sent back to be repaired. Returns the
 * word it found, or null.
 */
export const foreignTerm = (text: string): string | null =>
  text.match(/\b(islam|islamic|muslims?)\b/i)?.[0] ?? null;

/** Text without what the brief forbids: exclamation marks, dashes, quotation marks. */
export const tidy = (s: string) =>
  s
    .replace(/[!\u2013\u2014"“”]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Tidied text within `max` characters, cut after a whole word when it runs over. */
export const clean = (s: string, max: number) => {
  const text = tidy(s);
  if (text.length <= max) return text;
  const at = text.lastIndexOf(" ", max);
  return at > 0 ? text.slice(0, at) : text.slice(0, max);
};

/**
 * The day's verse, read alone in a notification and on the front page's card beside the place to
 * continue: about fifteen to thirty-five words, never past forty, since a longer one stretches
 * the card's row past its neighbor. Short verses are allowed but not asked for.
 */
export const MAX_VERSE_WORDS = 40;
export const VERSE_LENGTH = `about fifteen to thirty-five words, never more than ${MAX_VERSE_WORDS}`;

/** A text's words, counted. */
export const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;
