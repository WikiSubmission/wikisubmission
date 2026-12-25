import { Band, Bands, Page, PageHeader, Text } from "@ws/ui";
import { COMMUNITIES_DESCRIPTION, COMMUNITIES_LEDE } from "../../../content/communities";
import {
  communityAreas,
  communityVicinities,
  publishedCommunities,
} from "../../../lib/communities";
import { areaIsCountry, areaOrder, areaTitle } from "../../../lib/communities/areas";
import { areaTone, together } from "../../../lib/communities/order";
import { communityViewer, requestCountry, requestHere } from "../../../lib/communities/viewer";
import { JsonLd } from "../../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../../lib/meta/page-meta";
import { NearAreas } from "../near-areas";
import { CommunitiesNotice } from "../parts";

const PATH = "/communities";
const meta: PageMeta = {
  kind: "page",
  title: "Communities",
  shareTitle: "Submitter communities around the world",
  description: COMMUNITIES_DESCRIPTION,
  path: PATH,
  image: { kind: "page", p: "communities" },
  breadcrumbs: [["Communities", PATH]],
};
export const metadata = pageMeta(meta);

/** Rendered on request; the reads beneath are cached an hour and marked stale by a dashboard save. */
export const dynamic = "force-dynamic";

/**
 * The places, an area at a time, ordered for the reader by nearness (`NearAreas`), and within it a row a country,
 * titled only where a country's own area holds another (an area of many is one row, each card
 * saying its country instead), the places as tiles in the area's tone kept
 * together by region, those near the reader's city first. Each area starts open and folds under
 * its title. The groups online are the other view.
 */
export default async function Communities() {
  const [all, rows, viewer, country, vicinities, edge] = await Promise.all([
    publishedCommunities(),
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
      {/* Each area a stripe of its own, alternating. */}
      <Bands>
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
          <Band index={0}>
            <Text color="secondary" width="reading">
              No community is listed yet. The groups online are open now.
            </Text>
          </Band>
        )}
        {/* The notice closes the last area's stripe, on its ground, rather than taking one of its
            own. */}
        <Band index={areas.length} className="pt-0">
          <CommunitiesNotice />
        </Band>
      </Bands>
    </Page>
  );
}
