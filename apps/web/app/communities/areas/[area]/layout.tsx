import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { communityAreas, publishedCommunities } from "../../../../lib/communities";
import { areaFromSlug } from "../../../../lib/communities/areas";

/**
 * Turns away an area that does not exist, or holds no community, before the page's loading state
 * begins, so the response can still be a 404, as a community's layout does.
 */
export default async function AreaLayout({
  params,
  children,
}: {
  params: Promise<{ area: string }>;
  children: ReactNode;
}) {
  const area = areaFromSlug((await params).area, await communityAreas());
  if (area === null || !(await publishedCommunities()).some((c) => c.area === area)) notFound();
  return children;
}
