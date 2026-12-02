import { jsonLdText, type PageMeta } from "./page-meta";

/** A page's structured data as a script tag, from the same description its `pageMeta` takes. */
export function JsonLd({ page }: { page: PageMeta }) {
  return (
    <script
      type="application/ld+json"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD must be the script's raw text, escaped by jsonLdText
      dangerouslySetInnerHTML={{ __html: jsonLdText(page) }}
    />
  );
}
