import { site } from "@ws/site";
import { urlSet } from "../../../lib/meta/sitemaps";
import { recentHref, type Shelf, shelfHref, shelves } from "../../../lib/studio";
import { studioEntries } from "../../../lib/studio/catalog";

/** Studio's pages: its front, the newest, each shelf that holds something, each collection and each live file. */
export const dynamic = "force-dynamic";

export async function GET() {
  const files = await studioEntries().catch(() => []);
  const held = (Object.keys(shelves) as Shelf[]).filter((s) =>
    files.some((f) => (s === "archives" ? f.archival : f.medium === s)),
  );
  return urlSet([
    site.studio,
    ...(held.length > 1 ? [recentHref()] : []),
    ...held.map((s) => shelfHref(s)),
    ...files.map((f) => f.href),
  ]);
}
