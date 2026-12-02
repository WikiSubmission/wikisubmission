import { libraryShelves } from "@ws/db";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { publicLibrary } from "../../../../lib/library";

/**
 * Turns away a series that does not exist before the section's loading state begins, so the
 * response can still be a 404. See the sura layout beside the reader.
 */
export default async function SeriesLayout({
  params,
  children,
}: {
  params: Promise<{ section: string; series: string }>;
  children: ReactNode;
}) {
  const { section, series } = await params;
  const sections = await libraryShelves(publicLibrary());
  const found = sections.find((s) => s.slug === section)?.series.some((s) => s.slug === series);
  if (!found) notFound();
  return children;
}
