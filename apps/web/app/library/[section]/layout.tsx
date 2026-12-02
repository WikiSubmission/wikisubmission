import { libraryShelves } from "@ws/db";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { publicLibrary } from "../../../lib/library";

/**
 * Turns away a section that does not exist before the section's loading state begins, so the
 * response can still be a 404. See the sura layout beside the reader.
 */
export default async function SectionLayout({
  params,
  children,
}: {
  params: Promise<{ section: string }>;
  children: ReactNode;
}) {
  const { section } = await params;
  if (!(await libraryShelves(publicLibrary())).some((s) => s.slug === section)) notFound();
  return children;
}
