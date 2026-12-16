import { site } from "@ws/site";
import { BYLAWS } from "./bylaws";
import { LISTINGS } from "./legal";

/**
 * The documents the directors sign, each once: its key as the database keeps it, where it is
 * read, the date of its text, and the words above its signatures. A signature is for one dated
 * text, so a change to a document's date leaves every signature pending again. A new document is
 * an entry here and `<DocumentSignatures document="key" />` at its foot; the dashboard lists it
 * from here.
 */
export const SIGNED_DOCUMENTS = [
  {
    key: "bylaws",
    title: "Bylaws",
    href: site.bylaws,
    version: BYLAWS.updated,
    heading: "Adoption of bylaws",
    statement:
      "These signatures record the directors' approval to adopt these bylaws as WikiSubmission's governing rules. Adoption remains pending until every director has approved the same final text and the decision is recorded.",
  },
  {
    key: "listings",
    title: LISTINGS.title,
    href: site.listings,
    version: LISTINGS.updated,
    heading: "Adoption of the listing standard",
    statement:
      "These signatures record the directors' approval of this standard. Adoption remains pending until every director has approved the same text.",
  },
] as const satisfies ReadonlyArray<{
  key: string;
  title: string;
  href: string;
  /** The date of the text, YYYY-MM-DD: what a signature is for. */
  version: string;
  heading: string;
  statement: string;
}>;

export type SignedDocument = (typeof SIGNED_DOCUMENTS)[number];
export type SignedDocumentKey = SignedDocument["key"];

export const signedDocument = (key: SignedDocumentKey): SignedDocument =>
  SIGNED_DOCUMENTS.find((d) => d.key === key) as SignedDocument;

export const isSignedDocument = (value: unknown): value is SignedDocumentKey =>
  SIGNED_DOCUMENTS.some((d) => d.key === value);

/** Where a document's signatures stand on its page. */
export const SIGNATURES_ANCHOR = "director-signatures";
