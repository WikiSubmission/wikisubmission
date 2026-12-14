/**
 * Text as search compares it, as the database's `search_fold` folds it: curly quotes made
 * straight, the Turkish İ and ı as a plain i, then lowercase. The replacements come first, since
 * lowercasing İ alone gives an i with a combining dot. Each character folds to one, so a position
 * in the folded text is the same position in the text (`search-fold.json` holds the cases the site,
 * both apps and the database share).
 */
export function foldForSearch(text: string): string {
  return text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[İı]/g, "i").toLowerCase();
}

/**
 * Where each of `terms` stands in `text`, as folded, the earliest first and the longest where two
 * begin together, never overlapping: the spans to mark. Empty where folding changed the text's
 * length, which no case of ours does, rather than mark the wrong letters.
 */
export function foldedSpans(text: string, terms: readonly string[]): Array<[number, number]> {
  const folded = foldForSearch(text);
  if (folded.length !== text.length) return [];
  const words = [...new Set(terms.map(foldForSearch).filter(Boolean))].sort(
    (a, b) => b.length - a.length,
  );
  const spans: Array<[number, number]> = [];
  let at = 0;
  while (at < folded.length) {
    let found: [number, number] | null = null;
    for (const w of words) {
      const i = folded.indexOf(w, at);
      if (i >= 0 && (!found || i < found[0])) found = [i, i + w.length];
    }
    if (!found) break;
    spans.push(found);
    at = found[1];
  }
  return spans;
}
