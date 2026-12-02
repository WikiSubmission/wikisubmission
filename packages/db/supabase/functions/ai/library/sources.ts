// The readers: one per kind of source, each walking its material and handing the indexer
// documents cut into passages. A reader knows its material and nothing about embeddings or the
// library tables. Adding a kind of source is adding a reader under sources/, its names in
// kinds.ts, and a row to ai_sources. What the readers share is sources/common.ts; this module
// gathers them and keeps the names the indexer, the dashboard and the writers take from it.

import type { Kind } from "./kinds.ts";
import { readNewsletters } from "./newsletters.ts";
import { appendices } from "./sources/appendices.ts";
import { blog } from "./sources/blog.ts";
import { books } from "./sources/books.ts";
import { pdfMaterial, type Reader } from "./sources/common.ts";
import { files } from "./sources/files.ts";
import { quran } from "./sources/quran.ts";
import { recordings } from "./sources/recordings.ts";

export type {
  DocumentInput,
  MaterialPart,
  PassageInput,
  Reader,
  Source,
} from "./sources/common.ts";
export { blockText, FILE_TYPES, fileMaterial, titleFromName } from "./sources/common.ts";

/** Submitters Perspective, read from the publisher's complete archive. */
const newsletters: Reader = (_db, source, signal) => readNewsletters(source, pdfMaterial, signal);

export const READERS: Record<Kind, Reader> = {
  quran,
  recording: recordings,
  newsletter: newsletters,
  appendix: appendices,
  file: files,
  book: books,
  post: blog,
};
