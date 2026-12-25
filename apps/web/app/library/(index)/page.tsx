import {
  libraryCounts,
  libraryEntries,
  libraryFound,
  libraryLeaves,
  libraryShelves,
  listedLibrary,
  recentLibrary,
  type WsClient,
} from "@ws/db";
import { Band, Bands, Grid, Page, PageHeader, Pagination, Text, VStack } from "@ws/ui";
import { redirect } from "next/navigation";
import { drawSubjects, TopicShelf } from "../../../components/book-shelves";
import { WorkCard } from "../../../components/library/work-card";
import { ShelfName } from "../../../components/shelf-name";
import { NOTHING_PUBLISHED } from "../../../content/errors";
import { LIBRARY_LEDE } from "../../../content/library";
import { RECENTLY_ADDED } from "../../../content/shelves";
import { publicLibrary } from "../../../lib/library";
import { shelfLook } from "../../../lib/library/labels";
import { JsonLd } from "../../../lib/meta/json-ld";
import { pageMeta } from "../../../lib/meta/page-meta";
import { getTopicsOrNone } from "../../../lib/quran/topics";
import { WORK_GRID } from "../shelf-grid";
import { ShelfRow } from "../shelf-row";
import { ShelfSearch } from "../shelf-search";
import { shelfHref } from "../shelf-tools";

export const dynamic = "force-dynamic";
const meta = {
  kind: "page",
  title: "Library",
  shareTitle: "The WikiSubmission Library",
  description:
    "Books, archived talks and newsletters, community writing and scripture in the Library, with credits, transcripts and original sources.",
  path: "/library",
  image: { kind: "page", p: "library" },
} as const;
export const metadata = pageMeta(meta);

/** How many works a shelf's row shows. */
const ROW = 12;
/** How many found works a page shows. */
const PAGE = 48;

/**
 * The Library for readers: each section that holds works under its heading, its shelves as rows
 * of tiles, each series' name the way in to the whole of it. A section without series is one row.
 * The Library's bar chooses among the sections, and the dock holds the search. With `?q=`, the
 * works found by title or credit across every shelf take the shelves' place, the field above
 * them, as a section's page finds within itself.
 */
export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const db = publicLibrary();
  const filters = await searchParams;
  const query = filters.q?.trim() ?? "";
  if (query) return <Found db={db} query={query} page={Math.max(1, Number(filters.page) || 1)} />;
  const [sections, counts, topics] = await Promise.all([
    libraryShelves(db),
    libraryCounts(db),
    getTopicsOrNone(),
  ]);
  const subjects = drawSubjects(topics);
  const listed = listedLibrary(sections);
  const [recent, shown] = await Promise.all([
    recentLibrary(
      db,
      listed
        .flatMap(libraryLeaves)
        .filter((l) => counts[l.id])
        .map((l) => l.id),
      ROW,
    ),
    Promise.all(
      listed.map(async (section) => {
        const leaves = libraryLeaves(section).filter((l) => counts[l.id]);
        const rows = await Promise.all(
          leaves.map(async (leaf) => ({
            leaf,
            ...(await libraryEntries(db, {
              shelf: leaf.id,
              sort: leaf.sort,
              limit: ROW,
            })),
          })),
        );
        return { section, rows };
      }),
    ),
  ]);
  const held = shown.filter((s) => s.rows.length);
  // How many stripes stand before the sections: what is new, where anything is.
  const lead = recent.length ? 1 : 0;
  return (
    <Page header={<PageHeader title="Library" lede={LIBRARY_LEDE} />} backdrop="shelves">
      <JsonLd page={meta} />
      {/* The page in alternating stripes: what is new, then a stripe a section. */}
      <Bands>
        {recent.length ? (
          <Band index={0}>
            <ShelfRow level="section" title={RECENTLY_ADDED} works={recent} />
          </Band>
        ) : null}
        {held.length ? (
          held.map(({ section, rows }, index) => (
            // Each section a stripe after what is new, alternating.
            <Band key={section.id} index={index + lead}>
              {section.series.length ? (
                <VStack as="section" spacing="lg" aria-labelledby={`library-${section.slug}`}>
                  <ShelfName
                    level="h2"
                    font="title"
                    id={`library-${section.slug}`}
                    title={section.title}
                    href={`/library/${section.slug}`}
                  />
                  {rows.map(({ leaf, rows: works }) => (
                    <ShelfRow
                      key={leaf.id}
                      title={leaf.title}
                      href={`/library/${section.slug}/${leaf.slug}`}
                      works={works}
                    />
                  ))}
                </VStack>
              ) : (
                <section aria-label={section.title}>
                  <ShelfRow
                    level="section"
                    href={`/library/${section.slug}`}
                    title={section.title}
                    works={rows[0]?.rows ?? []}
                  />
                </section>
              )}
            </Band>
          ))
        ) : (
          <Band index={lead}>
            <Text color="secondary">{NOTHING_PUBLISHED}</Text>
          </Band>
        )}
        {/* The subjects the Library's works are read under, as the Quran's front page sets them. */}
        {subjects.length ? (
          <Band index={lead + Math.max(held.length, 1)}>
            <TopicShelf id="library-explore" title="Explore" subjects={subjects} />
          </Band>
        ) : null}
      </Bands>
    </Page>
  );
}

/** The works found across the Library, the field that found them above, a page at a time. */
async function Found({ db, query, page }: { db: WsClient; query: string; page: number }) {
  const { rows, more } = await libraryFound(db, { query, page, limit: PAGE });
  const look = shelfLook(rows);
  const grid = WORK_GRID[look];
  const href = (to: number) => shelfHref("/library", { query, page: to });
  // A page past the last (an old link, a hand-typed address) opens the first, where the count of
  // what the words find is not known.
  if (!rows.length && page > 1) redirect(href(1));
  return (
    <Page
      header={<PageHeader title="Library" lede={`Works that match "${query}".`} />}
      backdrop="shelves"
    >
      <JsonLd page={meta} />
      <VStack spacing="lg">
        <ShelfSearch path="/library" shelf="the Library" query={query} sort="" />
        {rows.length ? (
          <>
            <Grid
              cols={grid.cols}
              base={grid.base}
              lg={grid.lg}
              spacing="md"
              className="auto-rows-fr"
            >
              {rows.map((work) => (
                <WorkCard key={work.id} work={work} look={look} />
              ))}
            </Grid>
            {page > 1 || more ? (
              <Pagination
                label="Found works pages"
                page={page}
                previous={page > 1 ? href(page - 1) : null}
                next={more ? href(page + 1) : null}
              />
            ) : null}
          </>
        ) : (
          <Text color="secondary">{`Nothing in the Library matches "${query}".`}</Text>
        )}
      </VStack>
    </Page>
  );
}
