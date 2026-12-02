import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { genre } from "../../../lib/music/catalog";

/**
 * Turns away a genre that does not exist before the section's loading state begins, so the
 * response can still be a 404. See the sura layout beside the reader.
 */
export default async function GenreLayout({
  params,
  children,
}: {
  params: Promise<{ genre: string }>;
  children: ReactNode;
}) {
  if (!(await genre((await params).genre))) notFound();
  return children;
}
