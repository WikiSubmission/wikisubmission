import type { ReactNode } from "react";
import { communityVicinities, publishedCommunities, publishedOnline } from "../../lib/communities";
import { communityEntries } from "../../lib/communities/search-entries";
import { communityTrails } from "../../lib/communities/trail";
import { CommunitiesBar } from "./views";

/**
 * Every Communities page under one bar: the places and the groups online as a choice, or, beneath
 * them, the way down to the page shown (`communityTrails`), and what the communities' search at its
 * end looks through (`communityEntries`).
 */
export default async function CommunitiesLayout({ children }: { children: ReactNode }) {
  const [trails, places, online, vicinities] = await Promise.all([
    communityTrails(),
    publishedCommunities(),
    publishedOnline(),
    // A name to search by, so the bar stands without them.
    communityVicinities().catch(() => []),
  ]);
  return (
    <>
      <CommunitiesBar trails={trails} entries={communityEntries(places, online, vicinities)} />
      {children}
    </>
  );
}
