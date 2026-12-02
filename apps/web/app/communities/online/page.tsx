import { Page, PageHeader, Text, VStack } from "@ws/ui";
import { CommunitiesSearch } from "../../../components/communities/communities-search";
import { OnlineList } from "../../../components/communities/online-list";
import { COMMUNITIES_LEDE } from "../../../content/communities";
import { publishedCommunities, publishedOnline } from "../../../lib/communities";
import { cityOf } from "../../../lib/communities/labels";
import { communityEntries } from "../../../lib/communities/search-entries";
import { JsonLd } from "../../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../../lib/meta/page-meta";
import { CommunitiesNotice } from "../parts";
import { Views } from "../views";

const PATH = "/communities/online";
const meta: PageMeta = {
  kind: "page",
  title: "Communities online",
  description:
    "The submitters' groups online, on Discord, WhatsApp, Facebook and Reddit: the open ones to join today, and whom to ask for the rest.",
  path: PATH,
  image: { kind: "page", p: "communities-online" },
  breadcrumbs: [
    ["Communities", "/communities"],
    ["Online", PATH],
  ],
};
export const metadata = pageMeta(meta);

/** Rendered on request; the reads beneath are cached an hour and marked stale by a dashboard save. */
export const dynamic = "force-dynamic";

/**
 * The groups online as plain cards, in the order the dashboard keeps them, each naming the city of
 * the community it belongs to where that one is published. The places are the other view.
 */
export default async function Online() {
  const [online, places] = await Promise.all([publishedOnline(), publishedCommunities()]);
  const cityOfGroup = (g: (typeof online)[number]) => {
    const c = places.find((p) => p.id === g.community_id);
    return c ? cityOf(c) : undefined;
  };
  return (
    <Page header={<PageHeader title="Communities" lede={COMMUNITIES_LEDE} />} backdrop="town">
      <JsonLd page={meta} />
      <CommunitiesSearch entries={communityEntries(places, online)} />
      <VStack spacing="xl">
        <Views selected={PATH} />
        {online.length ? (
          <VStack width="reading">
            <OnlineList groups={online} city={cityOfGroup} />
          </VStack>
        ) : (
          <Text color="secondary" width="reading">
            No group is listed yet.
          </Text>
        )}
        <CommunitiesNotice />
      </VStack>
    </Page>
  );
}
