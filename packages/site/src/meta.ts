import { site, socials } from "./index.ts";

/**
 * What search engines and link previews read about WikiSubmission, as pure functions of the site
 * definition. The web app turns these into tags and JSON-LD; nothing here knows about a route.
 */

/**
 * The Arabic pause and recitation marks. A work's own marks (the Quran's footnote mark) are its
 * package's to remove, and its plain text is what a caller passes here.
 */
const MARKS = /[\u06d6-\u06ed]/g;

/** A sentence's end: its stop and any closing quote or bracket, with a space after. */
const SENTENCE_END = /[.?!]["'\u201d\u2019)]*(?= )/g;

/** A bracketed verse key and fewer than four words after it, at the end of a cut. */
const DANGLING_KEY = /(?<=\S)\s+\[\d{1,3}:\d{1,3}\](?:\s+\S+){0,3}$/;

/**
 * Text for a meta description or a card line: marks stripped, whitespace collapsed, and cut to
 * `max` characters. A cut ends at the last sentence that fits when that keeps at least half the
 * room, else at the last whole word with an ellipsis. A cut never splits a word or leaves a
 * bracket open, so it never splits a verse key, a number, or a citation, and it never ends on a
 * verse key with little or nothing of its verse after it.
 */
export function describe(text: string, max: number): string {
  const clean = text.replace(MARKS, "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const room = clean.slice(0, max + 1);
  let sentence = -1;
  for (const m of room.matchAll(SENTENCE_END)) sentence = m.index + m[0].length;
  if (sentence >= max / 2) return room.slice(0, sentence);
  const word = clean.slice(0, max).lastIndexOf(" ");
  let cut = word > 0 ? clean.slice(0, word) : clean.slice(0, max - 1);
  // A reference in brackets is kept whole or left out, never opened and cut.
  for (const [open, close] of [
    ["(", ")"],
    ["[", "]"],
  ] as const) {
    const at = cut.lastIndexOf(open);
    if (at > cut.lastIndexOf(close)) cut = cut.slice(0, at);
  }
  // A key heads the verse after it, so a key with a few words of its verse goes with them, and
  // a cut that then ends a verse's sentence needs no ellipsis.
  if (DANGLING_KEY.test(cut)) {
    cut = cut.replace(DANGLING_KEY, "");
    if (/[.?!]["'\u201d\u2019)]*$/.test(cut)) return cut;
  }
  return `${cut.replace(/[\s,;:.(]+$/, "")}…`;
}

/** The public origin joined to a site path. */
export const absolute = (path: string) => new URL(path, site.url).toString();

const ORGANIZATION_ID = `${site.url}/#organization`;
const WEBSITE_ID = `${site.url}/#website`;

/** The nonprofit, as Google reads it for the logo beside the name and the knowledge panel. */
export function organizationJsonLd() {
  return {
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: site.name,
    url: site.url,
    logo: { "@type": "ImageObject", url: absolute(site.logo) },
    description: site.description,
    nonprofitStatus: "https://schema.org/Nonprofit501c3",
    taxID: site.legal.ein,
    sameAs: socials.map((s) => s.href),
  };
}

/** The site, with the search box a result page may show beneath it. */
export function webSiteJsonLd() {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    name: site.name,
    url: site.url,
    description: site.summary,
    publisher: { "@id": ORGANIZATION_ID },
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${site.url}/search?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  };
}

/** A trail of named paths, first to last. */
export function breadcrumbJsonLd(trail: ReadonlyArray<readonly [name: string, path: string]>) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: trail.map(([name, path], i) => ({
      "@type": "ListItem",
      position: i + 1,
      name,
      item: absolute(path),
    })),
  };
}

export const ids = { organization: ORGANIZATION_ID, website: WEBSITE_ID };
