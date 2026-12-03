import { parseChapter } from "@ws/quran";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { quranQuery, type RawQuery } from "../../../../lib/reader/params";
import { Reader, readerMetadata } from "../reader";

type Params = { chapter: string };

/**
 * A sura for an address outside the kept set, rendered per request from its query and never
 * kept, so no address anyone makes up adds to the cache (`lib/reader/page-cache.ts`).
 */
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<RawQuery>;
}): Promise<Metadata> {
  return readerMetadata(parseChapter((await params).chapter), quranQuery(await searchParams));
}

export default async function LiveSuraPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<RawQuery>;
}) {
  const n = parseChapter((await params).chapter);
  if (!n) notFound();
  return <Reader n={n} query={quranQuery(await searchParams)} />;
}
