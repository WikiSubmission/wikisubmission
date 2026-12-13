import { type Edition, editionKey } from "@ws/quran";
import type { ReaderState } from "./href";

/**
 * The book edition that matches what the reader shows: its translation, with the Arabic when the
 * Arabic is on the page. Reading shows the Arabic when it is read in the original or sets the
 * Arabic beside each paragraph; the other modes show it with each verse when it is switched on. The other translations
 * a reader adds are not in it: a book holds one.
 */
export const bookEdition = (state: ReaderState, reading: boolean): Edition => ({
  language: state.primary,
  arabic: reading ? state.original || state.pairs.includes("arabic") : state.arabic,
});

/** The site's address for an edition's PDF (`app/quran/book/[edition]/route.ts`). */
export const bookHref = (edition: Edition) => `/quran/book/${editionKey(edition)}.pdf`;
