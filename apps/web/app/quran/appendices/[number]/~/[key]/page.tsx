import { parseAppendix } from "@ws/quran";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { keptQuery } from "../../../../../../lib/reader/page-cache";
import { Appendix, appendixMetadata } from "../../appendix";

type Params = { number: string; key: string };

/** An appendix as its address's query asks, which the proxy folds into `key`. */
export const generateStaticParams = (): Params[] => [];

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  return appendixMetadata(parseAppendix((await params).number));
}

export default async function KeptAppendixPage({ params }: { params: Promise<Params> }) {
  const { number, key } = await params;
  const n = parseAppendix(number);
  const query = n ? keptQuery({ kind: "appendix", appendix: n }, key) : null;
  if (!n || !query) notFound();
  return <Appendix n={n} query={query} />;
}
