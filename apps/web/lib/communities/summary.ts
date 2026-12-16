/** How many communities a summary names before it counts the rest. */
const PLACES = 5;

const listed = (words: string[]) =>
  words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : (words[0] ?? "");

/**
 * An area's sentence in the parts a page sets: the words before the count of the rest, how many
 * more it has past those it names (none when it names them all), and the words after. The page
 * links "N more" to the area's own page.
 */
export interface AreaSummary {
  before: string;
  more: number;
  after: string;
}

/** A community as an area of many countries names it: "Dubai (United Arab Emirates)". */
export const placed = (name: string, country: string) =>
  name && country ? `${name} (${country})` : name;

/**
 * An area in one plain line, with no full stop, under its title whether it is open or folded: its first
 * communities by their own names, never a vicinity's: "Los Angeles, Irvine, San Jose, Tucson,
 * Phoenix and 6 more" under United States. In an area of many countries each is followed by its
 * country in brackets (`placed`): "Pristina (Kosovo) and Stockholm (Sweden)" under Europe. A
 * country's own area is titled with it, so its caller gives the bare names. Five communities at
 * most are named, then how many more there are. An area with no place says nothing (null). The
 * apps say it in the same words (`RegionTitle.summary`, `regionSummary`).
 */
export function areaSummary(places: readonly string[]): AreaSummary | null {
  const names = [...new Set(places.filter(Boolean))];
  if (!names.length) return null;
  return names.length > PLACES
    ? {
        before: `${names.slice(0, PLACES).join(", ")} and `,
        more: names.length - PLACES,
        after: "",
      }
    : { before: listed(names), more: 0, after: "" };
}

/** The sentence as plain words, for a reader's ear and the tests: "... and 8 more" */
export const summaryWords = (s: AreaSummary) =>
  `${s.before}${s.more ? `${s.more} more` : ""}${s.after}`;
