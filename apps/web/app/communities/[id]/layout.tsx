import { COMMUNITY_ID } from "@ws/db";
import { notFound, permanentRedirect } from "next/navigation";
import type { ReactNode } from "react";
import { communityByAlias, publishedCommunity } from "../../../lib/communities";
import { VICINITY_ID } from "../../../lib/communities/vicinities";
import { publishedVicinity } from "./vicinity";

/**
 * Turns away a community that does not exist before the section's loading state begins, so the
 * response can still be a 404. See the sura layout beside the reader. A vicinity lives at the
 * same address, told from a community by the hyphen its id holds. An id a community had before,
 * or answers to besides its own, is sent on to its own address for good, so one address is the
 * page's and a link made to an old one still opens it.
 */
export default async function CommunityLayout({
  params,
  children,
}: {
  params: Promise<{ id: string }>;
  children: ReactNode;
}) {
  const { id } = await params;
  if (VICINITY_ID.test(id)) {
    if (!(await publishedVicinity(id))) notFound();
    return children;
  }
  if (!COMMUNITY_ID.test(id)) notFound();
  if (!(await publishedCommunity(id))) {
    const own = await communityByAlias(id);
    if (own) permanentRedirect(`/communities/${own}`);
    notFound();
  }
  return children;
}
