/**
 * Every redirect the site answers, read by `redirects()` in `next.config.ts`. Kept here
 * so the table can be read and tested without the framework. Next answers each with a 308, or a 307
 * where it is not `permanent`; either keeps the method, and carries the query over.
 */

import { site } from "@ws/site";
import { OLD_SITE_REDIRECTS } from "./old-site/redirects.ts";

export interface Redirect {
  source: string;
  destination: string;
  /** False for an address that waits for a page of its own: a 307, which nothing keeps. */
  permanent: boolean;
  has?: Array<{ type: "host"; value: string } | { type: "query"; key: string; value?: string }>;
}

/** The site's one origin. The other hosts send everything here, but for the paths each keeps. */
const ORIGIN = site.url;
const HOME = new URL(ORIGIN).host;

/**
 * Paths a host the site was once served from keeps serving itself (`web.` and `www.`). Apple's CDN
 * fetches the association file without following a redirect; an iOS build keeps the address it
 * was archived with for its API, packs, Library files and figures; mail providers POST to
 * unsubscribe links already sent, and a redirect would lose the body.
 */
const FORMER_HOST_SERVES = [
  ".well-known/",
  "api/",
  "email/unsubscribe/one-click",
  "library/file/",
  "quran/figures/",
] as const;

/**
 * Paths the bare domain keeps serving itself: the association file, which Apple's CDN fetches
 * for `applinks:wikisubmission.org` and for the passkeys' `webcredentials:` without following a
 * redirect.
 */
const APEX_HOST_SERVES = [".well-known/"] as const;

const literal = (text: string) => text.replaceAll(".", "\\.");

// Each host that is not the site's own sends its visitors there; the site's own host redirects
// nothing.
const former = `/:path((?!${FORMER_HOST_SERVES.map(literal).join("|")}).*)`;
const others = [
  { host: "web.wikisubmission.org", source: former },
  { host: "www.wikisubmission.org", source: former },
  {
    host: "wikisubmission.org",
    source: `/:path((?!${APEX_HOST_SERVES.map(literal).join("|")}).*)`,
  },
].filter((h) => h.host !== HOME);

const hosts: Redirect[] = others.map((h) => ({
  source: h.source,
  has: [{ type: "host" as const, value: literal(h.host) }],
  destination: `${ORIGIN}/:path`,
  permanent: true as const,
}));

const PATHS: Redirect[] = [
  // `/legal` is the parent of the legal documents; their group's directory is the Nonprofit page.
  { source: "/legal", destination: "/nonprofit", permanent: true },
  // The Nonprofit group's documents moved from under `/legal` to the root; an old link, and the
  // one a shipped app build opens, still lands.
  { source: "/legal/transparency", destination: site.transparency, permanent: true },
  { source: "/legal/bylaws", destination: site.bylaws, permanent: true },
  { source: "/legal/listings", destination: site.listings, permanent: true },
  // The topics stood in the Quran's reader. Links already shared, and the ones the apps make and
  // claim, still land.
  { source: "/quran/topics", destination: "/topics", permanent: true },
  { source: "/quran/topics/:slug", destination: "/topics/:slug", permanent: true },
  // Media is Music alone until the archive is built, so the address is kept for it.
  { source: "/media", destination: site.music, permanent: false },
  // The word a person types for help: every way to reach us is the Contact page.
  { source: "/support", destination: site.contactPage, permanent: true },
  // The old site's addresses, apart from the site's own (`old-site/`).
  ...OLD_SITE_REDIRECTS,
];

/**
 * The same paths asked on another host go to their home on the site's own in one step, rather
 * than to the same path there and on again: an old link or a search result for the bare domain
 * took two redirects to land. Before the host rules, which would take them first.
 */
const direct: Redirect[] = others.flatMap((h) =>
  PATHS.map((r) => ({
    ...r,
    has: [...(r.has ?? []), { type: "host" as const, value: literal(h.host) }],
    destination: `${ORIGIN}${r.destination}`,
  })),
);

export const REDIRECTS: Redirect[] = [...direct, ...hosts, ...PATHS];
