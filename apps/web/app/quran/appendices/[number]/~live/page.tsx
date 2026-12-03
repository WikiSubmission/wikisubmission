import { parseAppendix } from "@ws/quran";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { quranQuery, type RawQuery } from "../../../../../lib/reader/params";
import { Appendix, appendixMetadata } from "../appendix";

type Params = { number: string };

/**
 * An appendix for an address outside the kept set, rendered per request from its query and never
 * kept, so no address anyone makes up adds to the cache (`lib/reader/page-cache.ts`).
 */
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  return appendixMetadata(parseAppendix((await params).number));
}

export default async function LiveAppendixPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<RawQuery>;
}) {
  const n = parseAppendix((await params).number);
  if (!n) notFound();
  return <Appendix n={n} query={quranQuery(await searchParams)} />;
}
