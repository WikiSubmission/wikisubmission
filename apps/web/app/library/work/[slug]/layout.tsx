import { SLUG } from "@ws/db/contract";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { workBySlug } from "../../../../lib/library";

/**
 * Turns away a work that does not exist before the section's loading state begins, so the
 * response can still be a 404. See the sura layout beside the reader.
 */
export default async function WorkLayout({
  params,
  children,
}: {
  params: Promise<{ slug: string }>;
  children: ReactNode;
}) {
  const { slug } = await params;
  if (!SLUG.test(slug)) notFound();
  const { data, error } = await workBySlug(slug);
  if (error) throw error;
  if (!data) notFound();
  return children;
}
