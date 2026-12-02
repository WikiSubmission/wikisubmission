/**
 * A gloss as words to find in the English: its bracketed helpers dropped, since "(of)" is the
 * translator's and not the verse's, and its sentence's punctuation; the phrase, and the phrase
 * without a joining word before it ("And they said" as "they said"). Short words are left out,
 * as they would mark too much.
 */
export function glossTerms(gloss: string | null | undefined): string[] {
  if (!gloss) return [];
  const phrase = gloss
    .replace(/[([][^)\]]*[)\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[,.;:!?\s-]+|[,.;:!?\s-]+$/g, "");
  const joined = /^(?:and|so|then|but|or)\s+(.+)$/i.exec(phrase)?.[1];
  return [phrase, ...(joined ? [joined] : [])].filter((t) => t.length > 2);
}
