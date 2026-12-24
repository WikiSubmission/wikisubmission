import { makeZip, predictLength } from "client-zip";
import { fileDisposition, fileName, refusal } from "../../lib/library/files";
import { keptBody } from "../../lib/library/kept";
import { RECITATION_BUCKET, verseFile } from "../../lib/quran/recitations";
import type { StudioRecitation } from "../../lib/studio/catalog";

interface Entry {
  bucket: string;
  path: string;
  name: string;
  size: number;
  lastModified?: Date;
  /** What an unlisted file is named by (`link` in `createWsClient`). */
  link?: string;
}

/**
 * Kept files as one ZIP, read as a guest reads them. It is written as it is sent, one file after
 * another and none compressed, since pictures and recordings already are, so its length is known at the
 * start and a large collection is never held whole. A file that fails partway ends the download short,
 * which the browser says, rather than leaving that file out.
 */
export function sendZip(request: Request, title: string, entries: readonly Entry[]) {
  const headers = {
    "content-type": "application/zip",
    "content-disposition": fileDisposition(fileName(title, null, null, "all.zip"), false),
    "content-length": String(predictLength(entries.map(({ name, size }) => ({ name, size })))),
    "cache-control": "private, no-store",
  };
  if (!entries.length) return refusal(404, "Not found");
  if (request.method === "HEAD") return new Response(null, { headers });
  async function* files() {
    for (const { bucket, path, link, ...entry } of entries)
      yield {
        ...entry,
        input: await keptBody(bucket, path, request.signal, `studio zip ${bucket}/${path}`, link),
      };
  }
  return new Response(makeZip(files()), { headers });
}

/** A recitation's verses as that ZIP holds them, named so that they sort as they are recited. */
export const verseEntries = ({ reciter, suras }: StudioRecitation): Entry[] =>
  suras.flatMap(({ chapter, verses }) =>
    verses.map(({ verse, bytes }) => ({
      bucket: RECITATION_BUCKET,
      path: `${reciter}/${verseFile(chapter, verse)}`,
      name: `${[chapter, verse].map((n) => String(n).padStart(3, "0")).join("-")}.mp3`,
      size: bytes,
    })),
  );
