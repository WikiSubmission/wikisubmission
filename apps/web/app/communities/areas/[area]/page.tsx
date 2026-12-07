import { ButtonLink, ChevronGlyph, Page, PageHeader, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import {
  communityAreas,
  communityVicinities,
  publishedCommunities,
} from "../../../../lib/communities";
import {
  type Area,
  areaFromSlug,
  areaHref,
  areaIsCountry,
  areaOrder,
  areaTitle,
} from "../../../../lib/communities/areas";
import { areaTone, together } from "../../../../lib/communities/order";
import { JsonLd } from "../../../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../../../lib/meta/page-meta";
import { AreaGrid } from "../../area-grid";
import { CommunitiesNotice } from "../../parts";

type Params = { params: Promise<{ area: string }> };

/** Rendered on request; the reads beneath are cached an hour and marked stale by a dashboard save. */
export const dynamic = "force-dynamic";

function metaFor(area: string, areas: readonly Area[]): PageMeta {
  const title = areaTitle(area, areas);
  return {
    kind: "page",
    title: `Communities in ${title}`,
    description: `Every community of Submitters in ${title}, found by city, region or country: when they gather and the people to reach.`,
    path: areaHref(area),
    image: { kind: "page", p: "communities" },
    breadcrumbs: [
      ["Communities", "/communities"],
      [title, areaHref(area)],
    ],
  };
}

export async function generateMetadata({ params }: Params) {
  const areas = await communityAreas();
  const area = areaFromSlug((await params).area, areas);
  return area === null ? {} : pageMeta(metaFor(area, areas));
}

/**
 * An area's page, where its name leads from the index: every community in it at once, as the
 * suras' page sets every sura, in the order the index keeps them, found by place in the field
 * over them, so the dock stays the site's own search rather than a second field for the same.
 */
export default async function AreaPage({ params }: Params) {
  // The layout has turned away an area that names nothing or holds no community.
  const areas = await communityAreas();
  const area = areaFromSlug((await params).area, areas);
  if (area === null) notFound();
  const [all, vicinities] = await Promise.all([publishedCommunities(), communityVicinities()]);
  const here = all.filter((c) => c.area === area).sort(together);
  const title = areaTitle(area, areas);
  const meta = metaFor(area, areas);
  return (
    <Page
      header={
        <VStack spacing="md" alignment="leading">
          <ButtonLink href="/communities" variant="glass">
            <ChevronGlyph direction="back" aria-hidden />
            Communities
          </ButtonLink>
          <PageHeader title={title} />
        </VStack>
      }
      backdrop="town"
    >
      <JsonLd page={meta} />
      <VStack spacing="xl">
        <AreaGrid
          communities={here}
          tone={areaTone(area, areaOrder(areas))}
          label={title}
          vicinities={vicinities}
          named={!areaIsCountry(area, areas)}
        />
        <CommunitiesNotice />
      </VStack>
    </Page>
  );
}
