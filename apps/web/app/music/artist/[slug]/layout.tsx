import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { artist, tracks } from "../../../../lib/music/catalog";

/**
 * Turns away an artist that does not exist, or has no published track, before the section's
 * loading state begins, so the response can still be a 404. See the sura layout beside the reader.
 */
export default async function ArtistLayout({
  params,
  children,
}: {
  params: Promise<{ slug: string }>;
  children: ReactNode;
}) {
  const a = await artist((await params).slug);
  if (!a || !(await tracks({ artist: a.id })).length) notFound();
  return children;
}
