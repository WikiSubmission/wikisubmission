/**
 * Every kind of page the site publishes, and what each one is to a scraper: its Open Graph type
 * and its schema.org type, which `pageGraph` gives its node. A new section (the blog, music, the
 * Bible) is one row here, its case in `pageGraph` (a kind without one fails to type check), one
 * sitemap beside its routes, and pages that call `pageMeta` with the new kind.
 */
export const KINDS = {
  site: { og: "website", schema: "WebSite" },
  page: { og: "website", schema: "WebPage" },
  "scripture-chapter": { og: "article", schema: "Chapter" },
  "scripture-verse": { og: "article", schema: "Chapter" },
  document: { og: "article", schema: "Article" },
  track: { og: "music.song", schema: "MusicRecording" },
  artist: { og: "website", schema: "MusicGroup" },
} as const satisfies Record<string, { og: "website" | "article" | "music.song"; schema: string }>;

export type Kind = keyof typeof KINDS;
