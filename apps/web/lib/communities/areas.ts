import type { Row } from "@ws/db";
import { holdsEvery, placeText } from "./match.ts";
import { countryName } from "./time.ts";

/**
 * An area of the world a community is listed under, as `community_areas` holds it: its id as the
 * site's addresses carry it, its title, the order the page lists them in, and the countries that
 * fall in it by ISO 3166 alpha-2 code as Google gives them. The rows are content: the site reads
 * them (`communityAreas` in `lib/communities`) and the app reads the same table, so a change of
 * grouping reaches both at their next read. A country in no area falls in none until someone
 * chooses one. These helpers take the rows and keep no list of their own.
 */
export type Area = Pick<Row<"community_areas">, "id" | "title" | "position" | "countries">;

/** The areas in the page's order. */
export const areasInOrder = (areas: readonly Area[]): Area[] =>
  [...areas].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));

/** Every area's id in the page's order, then "" for the places in none. */
export const areaOrder = (areas: readonly Area[]): string[] => [
  ...areasInOrder(areas).map((a) => a.id),
  "",
];

/** The area a country falls in, by its code whatever its case; "" for one in none. */
export const areaOf = (country: string, areas: readonly Area[]): string => {
  const code = country.toUpperCase();
  return areas.find((a) => a.countries.some((c) => c.toUpperCase() === code))?.id ?? "";
};

/** A region's name; an id from before the ids took underscores (`united-states`) reads the same. */
export const areaTitle = (id: string, areas: readonly Area[]): string =>
  areas.find((a) => a.id === id.replaceAll("-", "_"))?.title ?? "Elsewhere";

/** A region's segment in its page's address: its id with hyphens, `elsewhere` for none. */
export const areaSlug = (id: string) => (id ? id.replaceAll("_", "-") : "elsewhere");

/** The region an address names; null where it names none. */
export const areaFromSlug = (slug: string, areas: readonly Area[]): string | null =>
  slug === "elsewhere" ? "" : (areas.find((a) => a.id === slug.replaceAll("-", "_"))?.id ?? null);

/** A region's page: every community in it, found by place. */
export const areaHref = (id: string) => `/communities/areas/${areaSlug(id)}`;

/**
 * Whether an area is one country's own: it holds that country alone, whatever it is titled
 * (Turkey, which the region names call Türkiye), or its title is the name of one it holds (the
 * United States, which also holds Puerto Rico), rather than a part of the world that holds many
 * (Europe). The places in no area are no country's. A card in an area of many says its country
 * where it would say its state, so Stockholm reads as Sweden's.
 */
export const areaIsCountry = (id: string, areas: readonly Area[]): boolean => {
  const area = areas.find((a) => a.id === id);
  if (!area) return false;
  return area.countries.length === 1 || area.countries.some((c) => countryName(c) === area.title);
};

/**
 * An area as a list of every community sets it: its id, its title, its places in the reader's
 * order, and whether it is one country's own (`areaIsCountry`).
 */
export interface ListedArea<P> {
  area: string;
  title: string;
  rows: P[];
  country: boolean;
}

/**
 * The country whose flag stands beside an area's title, by code, so no row repeats it: of one
 * country's own, the one its title names (the United States, which also holds Puerto Rico), else
 * the one its places share; none for an area of many.
 */
export function areaFlag(area: ListedArea<{ country: string }>): string | null {
  if (!area.country) return null;
  const codes = [...new Set(area.rows.map((c) => c.country.toUpperCase()))];
  return (
    codes.find((c) => countryName(c) === area.title) ??
    (codes.length === 1 ? codes[0] : null) ??
    null
  );
}

/**
 * The areas a list of every community shows: the one chosen, or every one where none is (All),
 * each holding only the places that hold every word typed, and none left empty.
 */
export function shownAreas<A extends ListedArea<Parameters<typeof placeText>[0]>>(
  areas: readonly A[],
  chosen: string | null,
  words: readonly string[],
): A[] {
  return areas
    .filter((a) => chosen === null || a.area === chosen)
    .map((a) =>
      words.length
        ? ({ ...a, rows: a.rows.filter((c) => holdsEvery(placeText(c), words)) } as A)
        : a,
    )
    .filter((a) => a.rows.length > 0);
}
