/**
 * How many steps back in the tab's history the page beneath a sheet stands, or 0 where it is not
 * directly beneath: every entry between must be one the sheet itself held (`held`), so closing it
 * never jumps over a page the reader went to in between. `paths` are the history's addresses, null
 * for one the browser will not name, and `at` is where the reader is.
 */
export function stepsToBase(
  paths: ReadonlyArray<string | null>,
  at: number,
  base: string,
  held: ReadonlySet<string>,
): number {
  for (let i = at - 1; i >= 0; i--) {
    const path = paths[i];
    if (path === base) return at - i;
    if (!path || !held.has(path)) return 0;
  }
  return 0;
}

/** The part of the browser's Navigation API read here; a browser without it answers undefined. */
interface History {
  currentEntry: { index: number } | null;
  entries: () => ReadonlyArray<{ url: string | null }>;
}

/** `stepsToBase` for this tab, or 0 where the browser does not say what its history holds. */
export function stepsBack(base: string, held: ReadonlySet<string>): number {
  const history = (window as { navigation?: History }).navigation;
  if (!history?.currentEntry) return 0;
  const paths = history.entries().map((entry) => (entry.url ? new URL(entry.url).pathname : null));
  return stepsToBase(paths, history.currentEntry.index, base, held);
}
