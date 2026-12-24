/**
 * The site's own places a word typed into search can reach, as the app's search reaches into
 * every room (`Suggestion.Place`): each by the words people use for it. Kept free of the site's
 * modules so the matching is tested on its own; `site.ts` gives each its name and address.
 */

export const PLACE_IDS = [
  "bookmarks",
  "appendices",
  "practices",
  "music",
  "favorites",
  "studio",
  "library",
  "communities",
] as const;

export type PlaceId = (typeof PLACE_IDS)[number];

/** The words that reach a place, any of them begun by what is typed. */
const WORDS: Record<PlaceId, readonly string[]> = {
  bookmarks: ["bookmarks", "saved"],
  appendices: ["appendices", "appendix"],
  practices: ["practices", "prayer times", "prayers", "fasting", "ramadan"],
  music: ["music", "tracks"],
  favorites: ["favorites"],
  studio: ["studio", "footage", "photos", "graphics", "sounds"],
  library: ["library", "submission library", "books", "works"],
  communities: ["communities", "community", "gatherings", "mosques"],
};

/** Fewer letters than this name too much at once to offer a place or a name. */
export const NAMED_FROM = 3;

/** Accents and case set aside, so "sufi" finds the name written with its marks. */
export const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The places the query begins one of the words for, in the app's order. */
export function placesNamed(query: string): PlaceId[] {
  const needle = plain(query.trim());
  if (needle.length < NAMED_FROM) return [];
  return PLACE_IDS.filter((id) => WORDS[id].some((w) => w.startsWith(needle)));
}

/** At most `max` of a list whose name holds the query, accents and case aside. */
export function namedIn<T>(
  query: string,
  list: readonly T[],
  name: (item: T) => string,
  max = 2,
): T[] {
  const needle = plain(query.trim());
  if (needle.length < NAMED_FROM) return [];
  return list.filter((item) => plain(name(item)).includes(needle)).slice(0, max);
}
