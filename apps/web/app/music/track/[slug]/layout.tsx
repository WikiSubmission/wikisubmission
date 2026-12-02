import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { track } from "../../../../lib/music/catalog";

/**
 * Turns away a track that does not exist before the section's loading state begins, so the
 * response can still be a 404. See the sura layout beside the reader.
 */
export default async function TrackLayout({
  params,
  children,
}: {
  params: Promise<{ slug: string }>;
  children: ReactNode;
}) {
  if (!(await track((await params).slug))) notFound();
  return children;
}
