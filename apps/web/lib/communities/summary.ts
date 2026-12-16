/** How many communities a summary names before it counts the rest, and how many countries. */
const PLACES = 5;
const NAMED = 3;

/** Countries English names with an article: "in the United States". The apps keep the same list. */
const ARTICLE =
  /^(United |Netherlands$|Philippines$|Bahamas$|Maldives$|Gambia$|Czech Republic$|Dominican Republic$|Central African Republic$)|Islands$/;
const said = (country: string) => (ARTICLE.test(country) ? `the ${country}` : country);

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

/**
 * An area in one plain sentence, under its title whether it is open or folded: its first
 * communities by their own names, never a vicinity's, and in an area of many countries, where
 * they are: "Los Angeles, Irvine, San Jose, Tucson, Phoenix and 6 more." under United States, "Pristina and
 * Stockholm in Kosovo and Sweden." under Europe. A country's own area is titled with it, so its
 * caller gives no countries and the sentence does not say it again. Five communities at most are
 * named, then how many more there are; three countries, then "and beyond". An area with no place
 * says nothing (null). The apps say it in the same words (`RegionTitle.summary`,
 * `regionSummary`).
 */
export function areaSummary(
  places: readonly string[],
  countries: readonly string[],
): AreaSummary | null {
  const names = [...new Set(places.filter(Boolean))];
  if (!names.length) return null;
  const where = [...new Set(countries.filter(Boolean))].map(said);
  const land =
    where.length > NAMED ? `${where.slice(0, NAMED).join(", ")} and beyond` : listed(where);
  const after = land ? ` in ${land}.` : ".";
  return names.length > PLACES
    ? { before: `${names.slice(0, PLACES).join(", ")} and `, more: names.length - PLACES, after }
    : { before: listed(names), more: 0, after };
}

/** The sentence as plain words, for a reader's ear and the tests: "... and 8 more." */
export const summaryWords = (s: AreaSummary) =>
  `${s.before}${s.more ? `${s.more} more` : ""}${s.after}`;
