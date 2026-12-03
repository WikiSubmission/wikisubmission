import { quranQuery, type RawQuery } from "../../../../lib/reader/params";
import { Introduction, introductionMetadata } from "../introduction";

/**
 * The introduction for an address outside the kept set, rendered per request from its query and
 * never kept, so no address anyone makes up adds to the cache (`lib/reader/page-cache.ts`).
 */
export const dynamic = "force-dynamic";

export const generateMetadata = introductionMetadata;

export default async function LiveIntroductionPage({
  searchParams,
}: {
  searchParams: Promise<RawQuery>;
}) {
  return <Introduction query={quranQuery(await searchParams)} />;
}
