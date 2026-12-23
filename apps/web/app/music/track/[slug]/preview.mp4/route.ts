import { open } from "node:fs/promises";
import { Readable } from "node:stream";
import { etagMatches, refusal } from "../../../../../lib/library/files";
import { track } from "../../../../../lib/music/catalog";
import { byteRange, previewHref, previewKey } from "../../../../../lib/music/preview";
import { forgetPreview, previewFile } from "../../../../../lib/music/preview-file";

type Props = { params: Promise<{ slug: string }> };

/**
 * A track's preview, which a messenger plays where the track's link is posted: made when it is
 * asked for (`previewFile`) and sent whole or a range at a time. The track is read on every request,
 * and again once a preview has been made, so one taken down or deleted stops here at once. No cache
 * may answer without asking (`no-cache`), or Cloudflare, which keeps an MP4 by its name, would go on
 * playing it.
 */
async function serve(request: Request, { params }: Props) {
  const { slug } = await params;
  const asked = await track(slug);
  if (!asked || !previewHref(asked)) return refusal(404, "Not found");
  const etag = `"${previewKey(asked)}"`;
  const headers = new Headers({
    "content-type": "video/mp4",
    "cache-control": "private, no-cache",
    "accept-ranges": "bytes",
    etag,
  });
  if (etagMatches(request.headers.get("if-none-match"), etag))
    return new Response(null, { status: 304, headers });

  let path: string | null;
  try {
    path = await previewFile(asked);
  } catch (error) {
    console.error(`preview ${slug}: ${error instanceof Error ? error.message : error}`);
    return refusal(503, "The preview is unavailable. Try again.", { "retry-after": "30" });
  }
  if (!path) return refusal(404, "Not found");
  const now = await track(slug);
  if (!now || previewKey(now) !== previewKey(asked)) return refusal(404, "Not found");

  // Opened before it is measured, so a preview let go meanwhile is still read to its end.
  const file = await open(path).catch(() => null);
  if (!file) {
    forgetPreview(asked);
    return refusal(503, "The preview is unavailable. Try again.", { "retry-after": "1" });
  }
  const { size } = await file.stat();
  const range = request.headers.get("range")?.trim() ?? "";
  const ifRange = request.headers.get("if-range");
  const ranged = range.startsWith("bytes=") && !range.includes(",");
  const part = ranged && (!ifRange || etagMatches(ifRange, etag)) ? byteRange(range, size) : null;
  if (ranged && !ifRange && !part) {
    await file.close();
    return refusal(416, null, { "content-range": `bytes */${size}` });
  }
  const { start, end } = part ?? { start: 0, end: size - 1 };
  headers.set("content-length", String(end - start + 1));
  if (part) headers.set("content-range", `bytes ${start}-${end}/${size}`);
  const status = part ? 206 : 200;
  if (request.method === "HEAD") {
    await file.close();
    return new Response(null, { status, headers });
  }
  const body = Readable.toWeb(file.createReadStream({ start, end }));
  return new Response(body as unknown as ReadableStream<Uint8Array>, { status, headers });
}

export { serve as GET, serve as HEAD };
