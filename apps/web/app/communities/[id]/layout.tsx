import { COMMUNITY_ID } from "@ws/db";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { publishedCommunity } from "../../../lib/communities";
import { VICINITY_ID } from "../../../lib/communities/vicinities";
import { publishedVicinity } from "./vicinity";

/**
 * Turns away a community that does not exist before the section's loading state begins, so the
 * response can still be a 404. See the sura layout beside the reader. A vicinity lives at the
 * same address, told from a community by the hyphen its id holds.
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
  if (!COMMUNITY_ID.test(id) || !(await publishedCommunity(id))) notFound();
  return children;
}
