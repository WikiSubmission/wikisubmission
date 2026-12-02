// Published books as a source, read from their PDFs on the CDN, listed in the source's settings.

import { readBooks } from "../settings.ts";
import {
  HEAD_MS,
  PDF_MS,
  pagePassages,
  pdfMaterial,
  pdfPieces,
  type Reader,
  within,
} from "./common.ts";

/**
 * Published books, by Dr. Khalifa and by other authors, read from their PDFs on the CDN. The list
 * is the source's `settings.books`, content edited in production, so a book joins by an edit to
 * that list. Every passage carries its author, so an answer credits the book to whoever wrote it,
 * and opens the PDF at its page. An entry the settings get wrong fails the source once the rest
 * are read, so its book is never taken for one that was removed and its passages deleted.
 */
export const books: Reader = async function* (_db, source, signal) {
  const { books: listed, refused } = readBooks(source.settings);
  for (const b of listed) {
    // A book the CDN cannot answer for goes on to its fetch, which fails for it alone.
    const head = await fetch(b.url, { method: "HEAD", signal: within(HEAD_MS, signal) }).catch(
      () => null,
    );
    const context = `${b.title}, by ${b.author}`;
    let fileBytes: Promise<Uint8Array> | undefined;
    const bytes = () =>
      (fileBytes ??= fetch(b.url, { signal: AbortSignal.timeout(PDF_MS) }).then(async (res) => {
        if (!res.ok) throw new Error(`${b.url}: ${res.status}`);
        return new Uint8Array(await res.arrayBuffer());
      }));
    // Only an ETag says the file is the one indexed; a length alone can match a replacement, and
    // without one the PDF is fetched and its text compared. What the settings say of the book
    // is in the fingerprint too, so a corrected title, author or address is not skipped past.
    const etag = head?.ok ? head.headers.get("etag") : null;
    yield {
      key: b.key,
      title: b.title,
      url: b.url,
      meta: {
        author: b.author,
        ...(b.note ? { note: b.note } : {}),
        ...(b.publisher ? { publisher: b.publisher } : {}),
      },
      ...(etag
        ? {
            fingerprint: `${b.url}|${b.title}|${b.author}|${etag}:${head?.headers.get("content-length") ?? ""}`,
          }
        : {}),
      artifact: async () => ({
        bytes: await bytes(),
        name: `${b.key}.pdf`,
        kind: "pdf",
        media_type: "application/pdf",
      }),
      material: async () => pdfMaterial(await bytes()),
      passages: async () => {
        const res = await fetch(b.url, { signal: AbortSignal.timeout(PDF_MS) });
        if (!res.ok) throw new Error(`${b.url}: ${res.status}`);
        return pagePassages(await pdfPieces(new Uint8Array(await res.arrayBuffer())), context).map(
          (p) =>
            p.meta?.page ? { ...p, meta: { ...p.meta, url: `${b.url}#page=${p.meta.page}` } } : p,
        );
      },
    };
  }
  if (refused.length) throw new Error(`settings refused: ${refused.join("; ")}`);
};
