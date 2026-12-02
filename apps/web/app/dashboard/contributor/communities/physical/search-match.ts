/** Match every word against the fields a view shows. */
export function matchesSearch(text: string, query: string): boolean {
  const haystack = text.toLocaleLowerCase();
  return query
    .trim()
    .toLocaleLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}
