import { libraryCounts, libraryFacets, libraryShelves } from "@ws/db";
import { ButtonLink, ChevronGlyph, Page, PageHeader, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { publicLibrary } from "../../../../lib/library";
import { JsonLd } from "../../../../lib/meta/json-ld";
import { pageMeta } from "../../../../lib/meta/page-meta";
import { ShelfGrid } from "../../shelf-grid";
import { ShelfTools, shelfSort, shelfYear } from "../../shelf-tools";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ section: string; series: string }>;
  searchParams: Promise<{ page?: string; sort?: string; q?: string; kind?: string; year?: string }>;
};

async function find(slug: string, seriesSlug: string) {
  const sections = await libraryShelves(publicLibrary());
  const section = sections.find((s) => s.slug === slug);
  return { section, series: section?.series.find((s) => s.slug === seriesSlug) };
}

export async function generateMetadata({ params }: Props) {
  const { section, series } = await params;
  const found = await find(section, series);
  return pageMeta({
    kind: "page",
    title: found.series ? `${found.series.title}, ${found.section?.title}` : "Library",
    description:
      found.series?.description ||
      `${found.series?.title ?? "A series"} in the Library's ${found.section?.title ?? "archive"}, with each work's credits, text and original source.`,
    path: `/library/${section}/${series}`,
    image: { kind: "page", p: "library" },
  });
}

/**
 * One series in full: its works as a grid of cards (tiles for recordings with a picture), in the
 * series' own order or the one the reader chose, found by name, a page at a time.
 */
export default async function SeriesPage({ params, searchParams }: Props) {
  const { section: sectionSlug, series: seriesSlug } = await params;
  const filters = await searchParams;
  const { section, series } = await find(sectionSlug, seriesSlug);
  if (!section || !series) notFound();
  const db = publicLibrary();
  const counts = await libraryCounts(db);
  const path = `/library/${section.slug}/${series.slug}`;
  return (
    <Page
      header={
        <VStack spacing="md" alignment="leading">
          <ButtonLink href={`/library/${section.slug}`} variant="glass">
            <ChevronGlyph direction="back" aria-hidden />
            {section.title}
          </ButtonLink>
          <PageHeader
            title={series.title}
            {...(series.description ? { lede: series.description } : {})}
          />
        </VStack>
      }
      backdrop="shelves"
    >
      <JsonLd
        page={{
          kind: "page",
          title: series.title,
          description: series.description || series.title,
          path,
        }}
      />
      <VStack spacing="lg">
        <ShelfTools
          path={path}
          shelf={series}
          sort={shelfSort(filters.sort)}
          query={filters.q?.trim() ?? ""}
          narrowing={{ kind: filters.kind || undefined, year: shelfYear(filters.year) }}
          facets={
            await libraryFacets(db, series.id, {
              kind: filters.kind || undefined,
              year: shelfYear(filters.year),
              query: filters.q,
            })
          }
        />
        <ShelfGrid
          db={db}
          shelf={series}
          total={counts[series.id] ?? 0}
          path={path}
          query={filters.q?.trim() || undefined}
          sort={shelfSort(filters.sort)}
          narrowing={{ kind: filters.kind || undefined, year: shelfYear(filters.year) }}
          page={Math.max(1, Number(filters.page) || 1)}
        />
      </VStack>
    </Page>
  );
}
