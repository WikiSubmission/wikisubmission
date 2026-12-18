import { site } from "@ws/site";
import type { Document } from "./document";

export const DIRECTORS = [
  { id: "sarim-a", name: "Sarim A.", location: "California, United States" },
  { id: "selami-b", name: "Selami B.", location: "California, United States" },
  { id: "homi-b", name: "Homi B.", location: "New South Wales, Australia" },
] as const;

/** The organization's records: bank statements, legal documents, and its particulars. */
export const TRANSPARENCY: Document = {
  file: "apps/web/content/transparency.ts",
  title: "Transparency",
  description:
    "WikiSubmission's bank statements, founding documents, and filings, with the organization's particulars.",
  updated: "2026-12-16",
  summary:
    "WikiSubmission is a nonprofit, and its records are open. This page holds who directs it, its financial statements, and its founding documents and filings.",
  sections: [
    {
      title: "Organization",
      facts: [
        { name: "Name", value: site.name },
        { name: "EIN", value: site.legal.ein },
        { name: "Tax-exempt status", value: "501(c)(3)" },
        {
          name: "Contact",
          value: site.contact,
          href: `mailto:${site.contact}`,
        },
        {
          name: "Business address",
          value: "7533 S Center View Ct, West Jordan, UT 84084, United States",
        },
        {
          name: "Board",
          value: DIRECTORS.map(({ name, location }) => `${name} (${location})`).join(", "),
        },
      ],
      paragraphs: [],
    },
    { id: "bank-statements", title: "Financial statements", paragraphs: [] },
    { id: "legal-documents", title: "Legal documents", paragraphs: [] },
    {
      title: "Bylaws",
      paragraphs: [
        `We publish these records as [section 7.2 of our bylaws](${site.bylaws}#section-7.2) asks.`,
      ],
    },
  ],
};
