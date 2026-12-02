// The book list a first import reads (`--bootstrap`); later imports rebuild it from the catalog.

/** A book as the source's settings list it. */
export interface Book {
  key: string;
  title: string;
  author: string;
  publisher?: string;
  /** The PDF on the CDN, which a citation opens at its page. */
  url: string;
  /**
   * A line about the book for readers: what it is and what it argues. It becomes the work's
   * description, which the site shows under the title. What an answer should know to credit the
   * book fairly (how to read what it quotes) is not written here but in the work's AI preface in
   * the dashboard, which is the only note the model is told to follow.
   */
  note?: string;
}

/**
 * The one host a book is fetched from. The indexer fetches with the service role from inside the
 * host's network, so an address anywhere else is refused rather than fetched.
 */
const BOOK_HOST = "cdn.wikisubmission.org";

/**
 * The books a source's settings list, and a line for each entry refused: one missing a field, or
 * whose address is not an https link on BOOK_HOST.
 */
export function readBooks(settings: Record<string, unknown>): { books: Book[]; refused: string[] } {
  if (!Array.isArray(settings.books))
    return { books: [], refused: ["settings.books is not a list"] };
  const books: Book[] = [];
  const refused: string[] = [];
  settings.books.forEach((entry, i) => {
    const b = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
    if (!["key", "title", "author", "url"].every((f) => typeof b[f] === "string")) {
      refused.push(`book ${i + 1} needs a key, title, author and url`);
      return;
    }
    const book = b as unknown as Book;
    const url = URL.parse(book.url);
    if (url?.protocol !== "https:" || url.hostname !== BOOK_HOST) {
      refused.push(`${book.key}: ${book.url} is not an https address on ${BOOK_HOST}`);
      return;
    }
    books.push(book);
  });
  return { books, refused };
}
