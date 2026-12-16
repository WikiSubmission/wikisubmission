/** What an area's summary counts: its listed places, the countries they are in, and what they list. */
export interface AreaFigures {
  places: number;
  countries: number;
  people: number;
  gatherings: number;
}

const counted = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * An area in one plain line, under its title whether it is open or folded: "11 places, 16 people
 * to reach and 12 gatherings", and "9 places in 6 countries, ..." where it holds more than one
 * country. A part that counts nothing is left out; an area with no place says nothing. The apps
 * say it in the same words (`Community.summary`).
 */
export function areaSummary({ places, countries, people, gatherings }: AreaFigures): string {
  if (!places) return "";
  const parts = [
    counted(places, "place", "places") +
      (countries > 1 ? ` in ${counted(countries, "country", "countries")}` : ""),
    people ? counted(people, "person to reach", "people to reach") : "",
    gatherings ? counted(gatherings, "gathering", "gatherings") : "",
  ].filter(Boolean);
  const last = parts.pop() as string;
  return parts.length ? `${parts.join(", ")} and ${last}` : last;
}

/** An area's figures from its communities and how many places they are listed as. */
export const areaFigures = (
  rows: ReadonlyArray<{ country: string; contactCount: number; meetups: readonly unknown[] }>,
  places: number,
): AreaFigures => ({
  places,
  countries: new Set(rows.map((c) => c.country).filter(Boolean)).size,
  people: rows.reduce((n, c) => n + c.contactCount, 0),
  gatherings: rows.reduce((n, c) => n + c.meetups.length, 0),
});
