import { notFound } from "next/navigation";
import { keptQuery } from "../../../../lib/reader/page-cache";
import { Front, frontMetadata } from "../../front";

type Params = { key: string };

export const metadata = frontMetadata;

/** The front page in the languages its address asks for, which the proxy folds into `key`. */
export const generateStaticParams = (): Params[] => [];

export default async function KeptQuranIndex({ params }: { params: Promise<Params> }) {
  const query = keptQuery({ kind: "index" }, (await params).key);
  if (!query) notFound();
  return <Front query={query} />;
}
