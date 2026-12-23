import { libraryCounts, libraryEntries, libraryFacets, libraryShelves } from "@ws/db";
import { ButtonLink, ChevronGlyph, Page, PageHeader, Text, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { publicLibrary } from "../../../../lib/library";
import { JsonLd } from "../../../../lib/meta/json-ld";
import { pageMeta } from "../../../../lib/meta/page-meta";
import { ShelfGrid } from "../../shelf-grid";
import { ShelfRow } from "../../shelf-row";
import { ShelfTools, shelfSort, shelfYear } from "../../shelf-tools";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ page?: string; sort?: string; q?: string; kind?: string; year?: string }>;
};

export async function generateMetadata({ params }: Props) {
  const { section } = await params;
  const s = (await libraryShelves(publicLibrary())).find((x) => x.slug === section);
  return pageMeta({
    kind: "page",
    title: s ? `${s.title} in the Library` : "Library",
    description:
      s?.description ||
      `${s?.title ?? "A section"} of the Library, with each work's credits, its text where there is any, and its original source.`,
    path: `/library/${section}`,
    image: { kind: "page", p: "library" },
  });
}

/**
 * One section of the Library: its series as rows of cards, each series' name the way in to it,
 * or, for a section that holds its works itself, those works as a grid a page at a time, ordered
 * and found by name with the shelf's tools.
 */
export default async function SectionPage({ params, searchParams }: Props) {
  const { section: slug } = await params;
  const filters = await searchParams;
  const db = publicLibrary();
  const [sections, counts] = await Promise.all([libraryShelves(db), libraryCounts(db)]);
  const section = sections.find((s) => s.slug === slug);
  if (!section) notFound();
  const path = `/library/${section.slug}`;
  // A series set off the Library's pages leaves these rows; its own page stays.
  const series = section.series.filter((s) => s.visibility !== "hidden" && counts[s.id]);
  const rows = await Promise.all(
    series.map(async (s) => ({
      shelf: s,
      ...(await libraryEntries(db, { shelf: s.id, sort: s.sort, limit: 12 })),
    })),
  );
  return (
    <Page
      header={
        <VStack spacing="md" alignment="leading">
          <ButtonLink href="/library" variant="glass">
            <ChevronGlyph direction="back" aria-hidden />
            Library
          </ButtonLink>
          <PageHeader
            title={section.title}
            {...(section.description ? { lede: section.description } : {})}
          />
        </VStack>
      }
      backdrop="shelves"
    >
      <JsonLd
        page={{
          kind: "page",
          title: section.title,
          description: section.description || section.title,
          path,
        }}
      />
      <VStack spacing="xl">
        {section.series.length ? (
          rows.length ? (
            rows.map(({ shelf, rows: works }) => (
              <ShelfRow
                key={shelf.id}
                level="section"
                title={shelf.title}
                href={`${path}/${shelf.slug}`}
                works={works}
              />
            ))
          ) : (
            <Text color="secondary">Nothing here yet.</Text>
          )
        ) : (
          <VStack spacing="sm">
            <ShelfTools
              path={path}
              shelf={section}
              sort={shelfSort(filters.sort)}
              query={filters.q?.trim() ?? ""}
              narrowing={{ kind: filters.kind || undefined, year: shelfYear(filters.year) }}
              facets={
                await libraryFacets(db, section.id, {
                  kind: filters.kind || undefined,
                  year: shelfYear(filters.year),
                  query: filters.q,
                })
              }
            />
            <ShelfGrid
              db={db}
              shelf={section}
              total={counts[section.id] ?? 0}
              path={path}
              query={filters.q?.trim() || undefined}
              sort={shelfSort(filters.sort)}
              narrowing={{ kind: filters.kind || undefined, year: shelfYear(filters.year) }}
              page={Math.max(1, Number(filters.page) || 1)}
            />
          </VStack>
        )}
      </VStack>
    </Page>
  );
}
