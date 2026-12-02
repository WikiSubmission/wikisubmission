import { parseChapter } from "@ws/quran";
import { notFound, permanentRedirect } from "next/navigation";
import type { ReactNode } from "react";
import { oldQuranAddress } from "../../../lib/old-site/quran-query";

/**
 * Turns away a sura that does not exist before the page's loading state begins. Once the loading
 * state streams, the response has already said 200, so a `notFound` in the page could no longer
 * make it a 404. A layout renders ahead of that boundary, so it is also where a segment that is
 * no sura is handed to the old site's addresses (`oldQuranAddress`) before it 404s.
 */
export default async function ChapterLayout({
  params,
  children,
}: {
  params: Promise<{ chapter: string }>;
  children: ReactNode;
}) {
  const { chapter } = await params;
  if (parseChapter(chapter)) return children;
  // The old site's address, kept apart in `lib/old-site/`.
  const old = oldQuranAddress(chapter);
  if (old) permanentRedirect(old);
  notFound();
}
