import { isPackId } from "@ws/db/contract";
import { currentPack } from "../../../../lib/quran/packs";

export const dynamic = "force-dynamic";

/**
 * One offline pack, lines of JSON (`packLines`), asked at the version the manifest names.
 * That version's bytes answer with an immutable cache header, since an address never holds
 * other bytes. The kept build is gzipped, and is undone on its way out: the framework drops a
 * handler's own Content-Encoding and Content-Length, so gzipped bytes would arrive unnamed and no
 * client would undo them. It compresses the lines again itself for a client that takes it, as
 * the edge does, but only for a type it knows as text, which is why the lines go out as plain
 * text and not under a type of their own; no client reads the type. Any other version, or none, is refused with the current one's path (409, never
 * kept), so an old address never takes on new content; the app asks the manifest again.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isPackId(id)) return Response.json({ error: "No such pack." }, { status: 404 });
  try {
    const pack = await currentPack(id);
    const asked = new URL(request.url).searchParams.get("v");
    if (asked !== pack.version) {
      return Response.json(
        {
          error: "Not the current version of this pack.",
          version: pack.version,
          path: `/api/packs/${id}?v=${pack.version}`,
        },
        { status: 409, headers: { "Cache-Control": "no-store" } },
      );
    }
    const lines = new Blob([new Uint8Array(pack.bytes)])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    return new Response(lines, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (error) {
    console.error("packs:", error instanceof Error ? error.message : JSON.stringify(error));
    return Response.json({ error: "The pack could not be built." }, { status: 503 });
  }
}
