import { parseChapter } from "@ws/quran";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { keptQuery } from "../../../../../lib/reader/page-cache";
import { Reader, readerMetadata } from "../../reader";

type Params = { chapter: string; key: string };

/** A sura as its address's query asks, which the proxy folds into `key`, kept once rendered. */
export const generateStaticParams = (): Params[] => [];

const read = async (params: Promise<Params>) => {
  const { chapter, key } = await params;
  const n = parseChapter(chapter);
  const query = n ? keptQuery({ kind: "chapter", chapter: n }, key) : null;
  return n && query ? { n, query } : null;
};

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const page = await read(params);
  return page ? readerMetadata(page.n, page.query) : {};
}

export default async function KeptSuraPage({ params }: { params: Promise<Params> }) {
  const page = await read(params);
  if (!page) notFound();
  return <Reader n={page.n} query={page.query} />;
}
