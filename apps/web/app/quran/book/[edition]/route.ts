import { editionLabel, editionOf } from "@ws/quran";
import { fileCache, fileDisposition, refusal } from "../../../../lib/library/files";
import { serveKept } from "../../../../lib/library/kept";
import { getEdition } from "../../../../lib/quran/book";

/**
 * The Quran as a book, at /quran/book/<edition>.pdf: the PDF built for a translation alone
 * ("english.pdf"), with the Arabic beside it ("english+arabic.pdf") or with a second translation
 * ("english+french.pdf"), shown in the browser
 * unless `?download` asks to save it. The address stays the same while the file behind it is
 * replaced at each publish, so a link to the book never goes stale; the file's hash is its
 * validator. It ends in `.pdf` so that the app, which opens the site's addresses as its own
 * screens, takes it for the file it is. Anyone may read it.
 */
async function serve(request: Request, { params }: { params: Promise<{ edition: string }> }) {
  const [, key = ""] = (await params).edition.match(/^(.+)\.pdf$/) ?? [];
  const edition = editionOf(key);
  if (!edition) return refusal(404, "Not found");
  let kept: Awaited<ReturnType<typeof getEdition>>;
  try {
    kept = await getEdition(key);
  } catch (error) {
    console.error(`quran book ${key}: ${error instanceof Error ? error.message : String(error)}`);
    return refusal(503, "The book is unavailable. Try again.");
  }
  if (!kept) return refusal(404, "Not found");

  const download = new URL(request.url).searchParams.has("download");
  return serveKept(request, {
    what: `quran book ${key}`,
    path: kept.storage_path,
    hash: kept.file_hash,
    size: kept.size_bytes,
    headers: new Headers({
      "content-type": "application/pdf",
      "content-disposition": fileDisposition(`Quran (${editionLabel(edition)}).pdf`, !download),
      "cache-control": fileCache(true),
      "accept-ranges": "bytes",
    }),
  });
}

export const GET = serve;
export const HEAD = serve;
