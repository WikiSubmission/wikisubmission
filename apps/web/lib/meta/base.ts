import { site } from "@ws/site";

/**
 * The origin every relative address in the head resolves against: the canonical, `og:url`, and
 * the card images. The site is served from its settled address; `web.` and `www.` redirect there
 * (`lib/redirects.ts`).
 */
export function metadataBase(): URL {
  return new URL(site.url);
}
