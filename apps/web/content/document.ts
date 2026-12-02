/**
 * A document: a page of prose the site stands behind. It opens with one paragraph in plain words,
 * then its sections. The policies and the transparency page are documents; see Documents in
 * `docs/Rules/design-system.md`.
 */
export interface DocumentSection {
  title: string;
  /**
   * The section's anchor, when something else names it: a live list a page appends, a link from
   * elsewhere. Without one it comes from the title, so a retitled section would move its anchor.
   */
  id?: string;
  /**
   * The text. A link lives in its sentence as `[words](href)`, never as a list beneath; the
   * contact address links itself.
   */
  paragraphs: string[];
  /** The section's particulars as name and value rows, set before its paragraphs. */
  facts?: Array<{ name: string; value: string; href?: string }>;
}
export interface Document {
  title: string;
  description: string;
  /** The day the text last changed, as an ISO date. */
  updated: string;
  /** The module that holds the text, from the repository root, so the page can link to its history. */
  file: string;
  /** The opening paragraph: what the document says, in plain words, before its sections. A page of records has none. */
  summary?: string;
  sections: DocumentSection[];
}
