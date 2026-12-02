import { SECTION_SITEMAPS, sitemapIndex } from "../../lib/meta/sitemaps";

/** The sitemap index: one sitemap per section, each beside its routes. */
export const dynamic = "force-static";

export function GET() {
  return sitemapIndex(SECTION_SITEMAPS);
}
