/** Accents and case set aside, so a word typed plainly finds one written with its marks. */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The words typed to find a bookmark, a tag's `#` set aside. */
export const findWords = (query: string): string[] =>
  query
    .split(/\s+/)
    .map((w) => plain(w.replace(/^#+|#+$/g, "")))
    .filter(Boolean);

/**
 * Whether every word typed is somewhere among what a bookmark's row shows (its name, a verse's
 * words or a title, its note, its tags), as the app's search of its bookmarks matches.
 */
export function holdsEvery(
  words: readonly string[],
  fields: ReadonlyArray<string | null | undefined>,
): boolean {
  const shown = fields.flatMap((f) => (f ? [plain(f)] : []));
  return words.every((w) => shown.some((f) => f.includes(w)));
}
