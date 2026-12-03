import { parseAppendix } from "@ws/quran";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Appendix, appendixMetadata } from "./appendix";

type Params = { number: string };

/**
 * An appendix at its bare address, rendered on first request and kept; a query is `~/[key]` or
 * `~live`.
 */
export const generateStaticParams = (): Params[] => [];

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  return appendixMetadata(parseAppendix((await params).number));
}

export default async function AppendixPage({ params }: { params: Promise<Params> }) {
  const n = parseAppendix((await params).number);
  if (!n) notFound();
  return <Appendix n={n} query={{}} />;
}
