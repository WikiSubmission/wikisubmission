/*
 * The tab's own entries as the browser keeps them (the Navigation API), read so a section's back
 * control can say and go where the reader came from without the site keeping a trail of its own
 * to hold straight. A browser without the API answers null everywhere, and the caller falls back
 * to what it can know without it: the section's front page, and the order of its routes.
 */

/** An entry as the API lists it: its address, absent where the browser withholds it. */
export interface HistoryEntry {
  url: string | null;
}

interface NavigationLike {
  currentEntry: { index: number } | null;
  entries(): HistoryEntry[];
}

const navigation = (): NavigationLike | null =>
  typeof window !== "undefined" && "navigation" in window
    ? (window as unknown as { navigation: NavigationLike }).navigation
    : null;

/** Where the open entry stands in the tab's list, or null where the browser does not say. */
export function entryIndex(): number | null {
  const at = navigation()?.currentEntry?.index;
  return at === undefined || at < 0 ? null : at;
}

/**
 * The nearest entry before `at` that is another page, and how many steps back it is. `samePage`
 * says whether an address is the page open now in another state (a sheet raised over it, a verse
 * landed on), which going back to would not leave. Null when every earlier entry is this page, or
 * one of them has no address to read.
 */
export function pageBefore(
  entries: readonly HistoryEntry[],
  at: number,
  samePage: (url: URL) => boolean,
): { url: URL; steps: number } | null {
  for (let i = at - 1; i >= 0; i--) {
    const raw = entries[i]?.url;
    if (!raw || !URL.canParse(raw)) return null;
    const url = new URL(raw);
    if (!samePage(url)) return { url, steps: at - i };
  }
  return null;
}

/** `pageBefore` for the entry open now; null too where the browser has no list to read. */
export function previousPage(samePage: (url: URL) => boolean) {
  const nav = navigation();
  const at = entryIndex();
  return nav && at !== null ? pageBefore(nav.entries(), at, samePage) : null;
}
