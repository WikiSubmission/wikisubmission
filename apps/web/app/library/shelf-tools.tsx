import type { LibraryShelf } from "@ws/db";
import { ChipLink, HStack, Rail, Segmented, SegmentedItem, Text, VStack } from "@ws/ui";
import { libraryFormat } from "../../lib/library/labels";
import { ShelfSearch } from "./shelf-search";

/** What a listing is narrowed to: a kind of work, a year, both or neither. */
export interface ShelfNarrowing {
  kind?: string | undefined;
  year?: number | undefined;
}

/**
 * The kinds and years a shelf holds, each with how many under the other's choice and the search
 * (`libraryFacets`), so a pair of chips never leads to nothing.
 */
export interface ShelfFacets {
  kinds: Array<{ kind: string; n: number }>;
  years: Array<{ year: number; n: number }>;
}

/** A year the address names, or none. */
export const shelfYear = (raw: string | undefined): number | undefined => {
  const y = Number(raw);
  return Number.isInteger(y) && y >= 1000 && y <= 9999 ? y : undefined;
};

/** The orders a reader may choose, after the shelf's own. */
export const SORTS = {
  date_desc: "Newest",
  date_asc: "Oldest",
  title: "Title",
} as const;
export type ShelfSort = keyof typeof SORTS;

/** How the shelf itself is ordered, as the choice names it. */
const OWN: Record<string, string> = {
  title: "By title",
  position: "By number",
  date_asc: "Oldest",
  date_desc: "Newest",
  custom: "Shelf order",
};

/** A sort the address names, or none for the shelf's own. */
export const shelfSort = (raw: string | undefined): ShelfSort | undefined =>
  raw && raw in SORTS ? (raw as ShelfSort) : undefined;

/** The address of a page of the shelf with its sort and search. */
export function shelfHref(
  path: string,
  {
    sort,
    query,
    kind,
    year,
    page,
  }: {
    sort?: ShelfSort | undefined;
    query?: string | undefined;
    kind?: string | undefined;
    year?: number | undefined;
    page?: number;
  },
) {
  const next = new URLSearchParams();
  if (query) next.set("q", query);
  if (sort) next.set("sort", sort);
  if (kind) next.set("kind", kind);
  if (year) next.set("year", String(year));
  if (page && page > 1) next.set("page", String(page));
  return next.size ? `${path}?${next}` : path;
}

/**
 * What a reader may do to a shelf before reading it: order it (the shelf's own order first, then
 * newest, oldest or by title, as one segmented choice of links) and find a work in it by name
 * (`ShelfSearch`). On a phone the search takes the row and the choice the next; on a wider screen
 * they share the row.
 */
export function ShelfTools({
  path,
  shelf,
  sort,
  query,
  narrowing = {},
  facets,
}: {
  path: string;
  shelf: LibraryShelf;
  sort: ShelfSort | undefined;
  query: string;
  narrowing?: ShelfNarrowing;
  /** The kinds and years to choose among; a row of chips for each that has more than one. */
  facets?: ShelfFacets | undefined;
}) {
  const own = shelf.sort ?? "title";
  // A choice the shelf's own order already is would be the same list twice.
  const choices = (Object.keys(SORTS) as ShelfSort[]).filter((s) => s !== own);
  const at = (change: Partial<ShelfNarrowing> & { sort?: ShelfSort | undefined }) =>
    shelfHref(path, { sort, query, ...narrowing, ...change });
  // A row stands where it offers a choice, or where it holds the one chosen, to let it go.
  const kinds = facets && (facets.kinds.length > 1 || narrowing.kind) ? facets.kinds : [];
  const years = facets && (facets.years.length > 1 || narrowing.year) ? facets.years : [];
  return (
    // The chips keep further from the order above them than from the grid beneath, which the page
    // sets against them: they are read with what they narrow.
    <VStack spacing="md">
      <HStack spacing="sm" className="flex-wrap">
        <Segmented aria-label={`Order of ${shelf.title}`}>
          <SegmentedItem href={at({ sort: undefined })} selected={!sort}>
            {OWN[own] ?? "Shelf order"}
          </SegmentedItem>
          {choices.map((s) => (
            <SegmentedItem key={s} href={at({ sort: s })} selected={sort === s}>
              {SORTS[s]}
            </SegmentedItem>
          ))}
        </Segmented>
        <ShelfSearch
          path={path}
          shelf={shelf.title}
          query={query}
          sort={sort ?? ""}
          narrowing={narrowing}
        />
      </HStack>
      {/* A chip chosen narrows the shelf to its kind or its year; chosen again, it lets go. */}
      {kinds.length || years.length ? (
        <VStack spacing="sm">
          {kinds.length ? (
            <Rail className="-mx-xs gap-xs px-xs" aria-label="Kinds">
              {kinds.map(({ kind, n }) => (
                <ChipLink
                  key={kind}
                  href={at({ kind: narrowing.kind === kind ? undefined : kind })}
                  selected={narrowing.kind === kind}
                >
                  {libraryFormat(kind)}
                  <Text as="span" font="caption" color="tertiary" className="ms-xs tabular-nums">
                    {n}
                  </Text>
                </ChipLink>
              ))}
            </Rail>
          ) : null}
          {years.length ? (
            <Rail className="-mx-xs gap-xs px-xs" aria-label="Years">
              {years.map(({ year, n }) => (
                <ChipLink
                  key={year}
                  href={at({ year: narrowing.year === year ? undefined : year })}
                  selected={narrowing.year === year}
                >
                  {String(year)}
                  <Text as="span" font="caption" color="tertiary" className="ms-xs tabular-nums">
                    {n}
                  </Text>
                </ChipLink>
              ))}
            </Rail>
          ) : null}
        </VStack>
      ) : null}
    </VStack>
  );
}
