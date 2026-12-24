import { isUuid } from "@ws/db";
import { makeZip, predictLength } from "client-zip";
import { fileDisposition, fileName, refusal } from "../../../../../lib/library/files";
import { keptBody } from "../../../../../lib/library/kept";
import { BUCKET, namesInZip } from "../../../../../lib/studio";
import { studioAlbum } from "../../../../../lib/studio/catalog";

export const dynamic = "force-dynamic";

/**
 * Every live file of a collection as one ZIP, read as a guest reads them. It is written as it is
 * sent, one file after another and none compressed, since pictures and recordings already are, so
 * its length is known at the start and a large collection is never held whole. A file that fails
 * partway ends the download short, which the browser says, rather than leaving that file out.
 */
async function serve(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return refusal(404, "Not found");
  let album: Awaited<ReturnType<typeof studioAlbum>>;
  try {
    album = await studioAlbum(id);
  } catch (error) {
    console.error(`studio collection ${id}:`, error);
    return refusal(503, "Studio is unavailable. Try again.");
  }
  if (!album) return refusal(404, "Not found");
  const names = namesInZip(album.files);
  const entries = album.files.map((file, i) => ({
    id: file.id,
    name: names[i] ?? file.filename,
    size: file.bytes,
    lastModified: new Date(file.created_at),
  }));
  const headers = {
    "content-type": "application/zip",
    "content-disposition": fileDisposition(fileName(album.title, null, null, "all.zip"), false),
    "content-length": String(predictLength(entries)),
    "cache-control": "private, no-store",
  };
  if (request.method === "HEAD") return new Response(null, { headers });
  async function* files() {
    for (const { id, ...entry } of entries)
      yield {
        ...entry,
        input: await keptBody(BUCKET, id, request.signal, `studio collection file ${id}`),
      };
  }
  return new Response(makeZip(files()), { headers });
}

export const GET = serve;
export const HEAD = serve;
