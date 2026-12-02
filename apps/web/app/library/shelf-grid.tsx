import { type LibraryShelf, libraryEntries, type WsClient } from "@ws/db";
import { Grid, Pagination, Text, VStack } from "@ws/ui";
import { redirect } from "next/navigation";
import { WorkCard } from "../../components/library/work-card";
import { shelfLook, type WorkLook } from "../../lib/library/labels";
import { type ShelfNarrowing, type ShelfSort, shelfHref } from "./shelf-tools";

/**
 * How many works a grid holds across, by the shelf's look, on a phone, a desk and a wide screen:
 * posters as the suras' grid, tiles and pictures three to a row, issues fewer, their words whole.
 */
export const WORK_GRID: Record<WorkLook, { base: 1 | 2; cols: 2 | 3 | 4; lg: 3 | 4 | 5 }> = {
  poster: { base: 2, cols: 3, lg: 4 },
  video: { base: 1, cols: 2, lg: 3 },
  issue: { base: 1, cols: 2, lg: 3 },
  story: { base: 1, cols: 2, lg: 3 },
};

/** How many works a shelf's page shows. */
const PAGE = 48;

/**
 * One shelf in full: its works a page at a time, in the shelf's own order or the one the reader
 * chose (`ShelfTools`), found by name where a query is set, each drawn by the shelf's look
 * (`shelfLook`), with the page and how many there are between Previous and Next.
 */
export async function ShelfGrid({
  db,
  shelf,
  total,
  path,
  query,
  sort,
  narrowing,
  page,
}: {
  db: WsClient;
  shelf: LibraryShelf;
  total: number;
  path: string;
  query?: string | undefined;
  sort?: ShelfSort | undefined;
  narrowing?: ShelfNarrowing;
  page: number;
}) {
  const { rows, more } = await libraryEntries(db, {
    shelf: shelf.id,
    sort: sort ?? shelf.sort,
    query,
    kind: narrowing?.kind,
    year: narrowing?.year,
    page,
    limit: PAGE,
  });
  const narrowed = Boolean(query || narrowing?.kind || narrowing?.year);
  const href = (to: number) => shelfHref(path, { sort, query, ...narrowing, page: to });
  // A page past the last (an old link, a hand-typed address) opens the last one there is: the
  // shelf's by its count, the first where the listing is narrowed and its count unknown.
  const last = narrowed ? 1 : Math.max(1, Math.ceil(total / PAGE));
  if (!rows.length && page > last) redirect(href(last));
  if (!rows.length)
    return (
      <Text color="secondary">
        {query
          ? `Nothing in ${shelf.title} matches "${query}".`
          : narrowed
            ? `Nothing in ${shelf.title} is of that kind or year.`
            : `Nothing in ${shelf.title} yet.`}
      </Text>
    );
  const look = shelfLook(rows);
  const grid = WORK_GRID[look];
  return (
    <VStack spacing="lg">
      <Grid cols={grid.cols} base={grid.base} lg={grid.lg} spacing="md" className="auto-rows-fr">
        {rows.map((work) => (
          <WorkCard key={work.id} work={work} look={look} shelfTitle={shelf.title} />
        ))}
      </Grid>
      {page > 1 || more ? (
        <Pagination
          label={`${shelf.title} pages`}
          page={page}
          pages={narrowed ? undefined : Math.ceil(total / PAGE)}
          previous={page > 1 ? href(page - 1) : null}
          next={more ? href(page + 1) : null}
        />
      ) : null}
    </VStack>
  );
}
