import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { trackHref } from "../../../../lib/music";
import { track } from "../../../../lib/music/catalog";

/**
 * Turns away a track that does not exist before the section's loading state begins, so the
 * response can still be a 404. See the sura layout beside the reader. An address from before a track
 * was renamed goes on to the one it has now; not for good, since a name can be changed back.
 */
export default async function TrackLayout({
  params,
  children,
}: {
  params: Promise<{ slug: string }>;
  children: ReactNode;
}) {
  const { slug } = await params;
  const found = await track(slug);
  if (!found) notFound();
  if (found.slug !== slug) redirect(trackHref(found.slug));
  return children;
}
