import { parseAppendix } from "@ws/quran";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { getAppendices } from "../../../../lib/quran";

/**
 * Turns away an appendix that does not exist before the page's loading state begins, so the
 * response can still be a 404. See the sura layout beside the reader.
 */
export default async function AppendixLayout({
  params,
  children,
}: {
  params: Promise<{ number: string }>;
  children: ReactNode;
}) {
  const n = parseAppendix((await params).number);
  if (!n || !(await getAppendices()).some((a) => a.number === n)) notFound();
  return children;
}
