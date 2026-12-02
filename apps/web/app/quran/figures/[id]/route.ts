import { getFigure } from "../../../../lib/quran";

/**
 * A picture from the introduction or an appendix: a scan, a diagram, an Arabic word set as a
 * picture. Its id is a hash of its bytes, so an address never changes what it shows and the
 * browser may keep it for good. No CDN stands in front of the web service, so each new visitor's
 * first request still reads the database (`getFigure`).
 */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const figure = await getFigure((await params).id);
  if (!figure) return new Response("Not found", { status: 404 });
  // Only pictures leave here, whatever a row says, and the browser must not guess otherwise.
  if (!figure.mime.startsWith("image/")) return new Response("Not a picture", { status: 415 });
  return new Response(figure.bytes.buffer as ArrayBuffer, {
    headers: {
      "content-type": figure.mime,
      "x-content-type-options": "nosniff",
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
}
