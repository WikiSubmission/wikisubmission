import { site } from "@ws/site";
import type { MetadataRoute } from "next";
import { SECTION_SITEMAPS } from "../lib/meta/sitemaps";

/**
 * Everything a reader can read may be crawled. Disallowed are the routes with nothing to read or
 * an unbounded space of addresses: the account callbacks, the cache hook and the dashboard. Sign in and search stay crawlable on purpose: they carry `noindex`, and a
 * crawler has to read the page to see it. A disallowed page can still be indexed blind from its
 * links. The brand gallery sends a crawler on to sign in, which carries `noindex` itself.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/auth/", "/revalidate", site.dashboard],
    },
    sitemap: ["/sitemap.xml", ...SECTION_SITEMAPS].map((p) => `${site.url}${p}`),
  };
}
