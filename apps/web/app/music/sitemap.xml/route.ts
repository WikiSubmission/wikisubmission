import { site } from "@ws/site";
import { urlSet } from "../../../lib/meta/sitemaps";
import { artistHref, genreHref, trackHref } from "../../../lib/music";
import { genres, tracks } from "../../../lib/music/catalog";

/** Music's pages: the catalog, each genre with a published track, each artist and each track. */
export const dynamic = "force-dynamic";

export async function GET() {
  const [list, kinds] = await Promise.all([tracks().catch(() => []), genres().catch(() => [])]);
  return urlSet([
    site.music,
    ...kinds.map((g) => genreHref(g.slug)),
    ...new Set(list.flatMap((s) => s.artists.map((a) => artistHref(a.slug)))),
    ...list.map((s) => trackHref(s.slug)),
  ]);
}
