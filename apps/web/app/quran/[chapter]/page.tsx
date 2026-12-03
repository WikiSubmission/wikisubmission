import { parseChapter } from "@ws/quran";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Reader, readerMetadata } from "./reader";

type Params = { chapter: string };

/**
 * A sura at its bare address, rendered on first request and kept (`docs/Features/quran-reader.md`).
 * An address with a query the server reads is a kept form beside it (`~/[key]`) or the live one
 * (`~live`).
 */
export const generateStaticParams = (): Params[] => [];

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  return readerMetadata(parseChapter((await params).chapter), {});
}

export default async function SuraPage({ params }: { params: Promise<Params> }) {
  const n = parseChapter((await params).chapter);
  if (!n) notFound();
  return <Reader n={n} query={{}} />;
}
