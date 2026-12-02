import { isLive, siteGroups } from "@ws/site";
import { SECTION_SITEMAPS, urlSet } from "../../lib/meta/sitemaps";

/**
 * The pages outside any section: the home, each group's own page (Scripture, Nonprofit), which
 * the site map does not list as a link, and every live internal link from the site map that no
 * section sitemap lists.
 * A section is a sitemap at `<section>/sitemap.xml`, so `/quran` and `/communities` stay out
 * here. Planned links stay out.
 */
export const dynamic = "force-static";

const SECTIONS = SECTION_SITEMAPS.flatMap((p) =>
  p.endsWith("/sitemap.xml") ? [p.slice(0, -"/sitemap.xml".length)] : [],
);
const inSection = (href: string) =>
  SECTIONS.some((s) => href === s || href.startsWith(`${s}/`) || href.startsWith(`${s}?`));

export function GET() {
  const internal = siteGroups
    .flatMap((g) => g.links)
    .filter((l) => isLive(l) && !l.external && !inSection(l.href))
    .map((l) => l.href);
  const homes = siteGroups.flatMap((g) => (g.home ? [g.home] : []));
  return urlSet([...new Set(["/", ...homes, ...internal])]);
}
