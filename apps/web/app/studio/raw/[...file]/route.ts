import { isUuid } from "@ws/db";
import { fileCache, fileDisposition, refusal } from "../../../../lib/library/files";
import { serveKept } from "../../../../lib/library/kept";
import { BUCKET, linkable, rawHref } from "../../../../lib/studio";
import { studioRaw } from "../../../../lib/studio/catalog";

/**
 * A live file at an address that does not change, for other apps and sites to show
 * from here (`linkable` says which). It is read as a guest reads it, so a file taken down answers
 * 404, and a copy already kept by a browser or the edge is let go of within the hour (`fileCache`).
 * A recitation's file can be made again at the same id, so when it last changed is in its validator.
 */
async function serve(request: Request, { params }: { params: Promise<{ file: string[] }> }) {
  const [id = ""] = (await params).file;
  if (!isUuid(id)) return refusal(404, "Not found");
  let file: Awaited<ReturnType<typeof studioRaw>>;
  try {
    file = await studioRaw(id);
  } catch (error) {
    console.error(`studio raw ${id}:`, error);
    return refusal(503, "Studio is unavailable. Try again.");
  }
  if (!file?.mime || !linkable(file)) return refusal(404, "Not found");
  // Any site's code may read it, not only show it, and see its length and its ranges.
  const headers = new Headers({
    "access-control-allow-origin": "*",
    "access-control-expose-headers": "accept-ranges, content-length, content-range, etag",
    "cache-control": fileCache(true),
  });
  // One address each, so what the edge keeps is not kept again under every other spelling.
  const href = rawHref(file);
  if (new URL(request.url).pathname !== new URL(href, request.url).pathname) {
    headers.set("location", href);
    return new Response(null, { status: 301, headers });
  }
  headers.set("content-type", file.mime);
  headers.set("content-disposition", fileDisposition(file.filename, true));
  headers.set("accept-ranges", "bytes");
  return serveKept(request, {
    what: `studio raw ${id}`,
    bucket: BUCKET,
    path: file.id,
    hash: `${file.id}-${Date.parse(file.updated_at)}`,
    size: file.bytes,
    headers,
  });
}

export const GET = serve;
export const HEAD = serve;
