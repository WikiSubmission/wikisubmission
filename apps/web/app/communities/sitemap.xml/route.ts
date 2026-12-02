import { communityVicinities, publishedCommunities } from "../../../lib/communities";
import { areaHref } from "../../../lib/communities/areas";
import { vicinityHref, vicinityMembers } from "../../../lib/communities/vicinities";
import { urlSet } from "../../../lib/meta/sitemaps";

/**
 * The communities' pages: the index, each area holding a community, each vicinity holding two or
 * more, and each published community.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const all = await publishedCommunities().catch(() => []);
  const areas = [...new Set(all.map((c) => c.area))].map(areaHref);
  const vicinities = (await communityVicinities().catch(() => []))
    .filter((v) => vicinityMembers(v.id, all).length)
    .map((v) => vicinityHref(v.id));
  return urlSet([
    "/communities",
    "/communities/online",
    ...areas,
    ...vicinities,
    ...all.map((c) => `/communities/${c.id}`),
  ]);
}
