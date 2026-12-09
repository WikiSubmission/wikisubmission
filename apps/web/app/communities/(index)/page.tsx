import { Page, PageHeader, Text, VStack } from "@ws/ui";
import { CommunitiesSearch } from "../../../components/communities/communities-search";
import { COMMUNITIES_DESCRIPTION, COMMUNITIES_LEDE } from "../../../content/communities";
import {
  communityAreas,
  communityVicinities,
  publishedCommunities,
  publishedOnline,
} from "../../../lib/communities";
import { areaIsCountry, areaOrder, areaTitle } from "../../../lib/communities/areas";
import { areaTone, together } from "../../../lib/communities/order";
import { communityEntries } from "../../../lib/communities/search-entries";
import { communityViewer, requestCountry, requestHere } from "../../../lib/communities/viewer";
import { JsonLd } from "../../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../../lib/meta/page-meta";
import { NearAreas } from "../near-areas";
import { CommunitiesNotice } from "../parts";
import { Views } from "../views";
import { YourCommunity } from "../your-community";

const PATH = "/communities";
const meta: PageMeta = {
  kind: "page",
  title: "Communities",
  description: COMMUNITIES_DESCRIPTION,
  path: PATH,
  image: { kind: "page", p: "communities" },
  breadcrumbs: [["Communities", PATH]],
};
export const metadata = pageMeta(meta);

/** Rendered on request; the reads beneath are cached an hour and marked stale by a dashboard save. */
export const dynamic = "force-dynamic";

/**
 * The places: a signed-in Submitter's own community first, or the way to choose one; then an area
 * at a time, ordered for the reader by nearness (`NearAreas`), and within it a row a country,
 * titled only where a country's own area holds another (an area of many is one row, each card
 * saying its country instead), the places as tiles in the area's tone kept
 * together by region, those near the reader's city first. Each area starts open and folds under
 * its title. The groups online are the other view.
 */
export default async function Communities() {
  const [all, online, rows, viewer, country, vicinities, edge] = await Promise.all([
    publishedCommunities(),
    publishedOnline(),
    communityAreas(),
    communityViewer(),
    requestCountry(),
    communityVicinities(),
    requestHere(),
  ]);
  const order = areaOrder(rows);
  const areas = order
    .map((area) => ({
      area,
      title: areaTitle(area, rows),
      tone: areaTone(area, order),
      rows: all.filter((c) => c.area === area).sort(together),
      country: areaIsCountry(area, rows),
    }))
    .filter((g) => g.rows.length);
  return (
    <Page header={<PageHeader title="Communities" lede={COMMUNITIES_LEDE} />} backdrop="town">
      <JsonLd page={meta} />
      <CommunitiesSearch entries={communityEntries(all, online)} />
      <VStack spacing="xl">
        <Views selected={PATH} />
        {viewer?.submitter ? <YourCommunity viewer={viewer} all={all} /> : null}
        {areas.length ? (
          <NearAreas
            areas={areas}
            here={viewer?.here ?? edge}
            signedIn={!!viewer}
            own={viewer?.community ?? null}
            country={country}
            vicinities={vicinities}
          />
        ) : (
          <Text color="secondary" width="reading">
            No community is listed yet. The groups online are open now.
          </Text>
        )}
        <CommunitiesNotice />
      </VStack>
    </Page>
  );
}
