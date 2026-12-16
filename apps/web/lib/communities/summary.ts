/** How many places or countries a summary names before it says there are more. */
const NAMED = 3;

/** Countries English names with an article: "in the United States". The apps keep the same list. */
const ARTICLE =
  /^(United |Netherlands$|Philippines$|Bahamas$|Maldives$|Gambia$|Czech Republic$|Dominican Republic$|Central African Republic$)|Islands$/;
const said = (country: string) => (ARTICLE.test(country) ? `the ${country}` : country);

const listed = (words: string[]) =>
  words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : (words[0] ?? "");

/**
 * An area in one plain sentence, under its title whether it is open or folded: its first
 * communities by their own names, never a vicinity's, and in an area of many countries, where
 * they are: "Los Angeles, Irvine, San Jose and more." under United States, "Pristina and Stockholm in Kosovo and Sweden."
 * under Europe. A country's own area is titled with it, so its caller gives no countries and the
 * sentence does not say it again. Three places at most are named, then "and more"; three
 * countries, then "and beyond". No figures: the title carries the count. An area with
 * no place says nothing. The apps say it in the same words (`RegionTitle.summary`,
 * `regionSummary`).
 */
export function areaSummary(places: readonly string[], countries: readonly string[]): string {
  if (!places.some(Boolean)) return "";
  const where = [...new Set(countries.filter(Boolean))].map(said);
  const names = [...new Set(places.filter(Boolean))];
  const named =
    places.length > NAMED ? `${places.slice(0, NAMED).join(", ")} and more` : listed([...places]);
  const land =
    where.length > NAMED ? `${where.slice(0, NAMED).join(", ")} and beyond` : listed(where);
  return land ? `${named} in ${land}.` : `${named}.`;
}
