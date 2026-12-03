import { quranQuery, type RawQuery } from "../../../lib/reader/params";
import { Front, frontMetadata } from "../front";

/**
 * The front page for an address outside the kept set, rendered per request from its query and
 * never kept, so no address anyone makes up adds to the cache (`lib/reader/page-cache.ts`).
 */
export const dynamic = "force-dynamic";

export const metadata = frontMetadata;

export default async function LiveQuranIndex({
  searchParams,
}: {
  searchParams: Promise<RawQuery>;
}) {
  return <Front query={quranQuery(await searchParams)} />;
}
