import { notFound } from "next/navigation";
import { keptQuery } from "../../../../../lib/reader/page-cache";
import { Introduction, introductionMetadata } from "../../introduction";

type Params = { key: string };

export const generateMetadata = introductionMetadata;

/** The introduction as its address's query asks, which the proxy folds into `key`. */
export const generateStaticParams = (): Params[] => [];

export default async function KeptIntroductionPage({ params }: { params: Promise<Params> }) {
  const query = keptQuery({ kind: "introduction" }, (await params).key);
  if (!query) notFound();
  return <Introduction query={query} />;
}
