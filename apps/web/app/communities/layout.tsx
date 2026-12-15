import type { ReactNode } from "react";
import { publishedCommunities, publishedOnline } from "../../lib/communities";
import { communityEntries } from "../../lib/communities/search-entries";
import { communityTrails } from "../../lib/communities/trail";
import { CommunitiesBar } from "./views";

/**
 * Every Communities page under one bar: the places and the groups online as a choice, or, beneath
 * them, the way down to the page shown (`communityTrails`), and what the communities' search at its
 * end looks through (`communityEntries`).
 */
export default async function CommunitiesLayout({ children }: { children: ReactNode }) {
  const [trails, places, online] = await Promise.all([
    communityTrails(),
    publishedCommunities(),
    publishedOnline(),
  ]);
  return (
    <>
      <CommunitiesBar trails={trails} entries={communityEntries(places, online)} />
      {children}
    </>
  );
}
