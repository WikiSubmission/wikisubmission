import { site } from "@ws/site";

/*
 * The sitemaps. `/sitemap.xml` is an index of one sitemap per section, and each section owns its
 * own beside its routes: the Quran's is `app/quran/sitemap.ts`. A new section (the blog, music,
 * the Bible) adds its file there and its path here, and robots.txt lists it through this.
 */
export const SECTION_SITEMAPS = [
  "/sitemap-pages.xml",
  "/quran/sitemap.xml",
  "/communities/sitemap.xml",
  "/music/sitemap.xml",
  "/studio/sitemap.xml",
  "/library/sitemap.xml",
  "/topics/sitemap.xml",
] as const;

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const xml = (body: string) =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?>\n${body}\n`, {
    headers: { "content-type": "application/xml; charset=utf-8" },
  });

/** A sitemap index over the given paths. */
export const sitemapIndex = (paths: readonly string[]) =>
  xml(
    `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths
      .map((p) => `<sitemap><loc>${escapeXml(`${site.url}${p}`)}</loc></sitemap>`)
      .join("\n")}\n</sitemapindex>`,
  );

/** A sitemap of the given paths. */
export const urlSet = (paths: readonly string[]) =>
  xml(
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths
      .map((p) => `<url><loc>${escapeXml(`${site.url}${p}`)}</loc></url>`)
      .join("\n")}\n</urlset>`,
  );
