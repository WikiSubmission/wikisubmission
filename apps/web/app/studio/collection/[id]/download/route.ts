import { refusal } from "../../../../../lib/library/files";
import { BUCKET, namesInZip } from "../../../../../lib/studio";
import { studioAlbum, studioRecitation } from "../../../../../lib/studio/catalog";
import { sendZip, verseEntries } from "../../../zip";

export const dynamic = "force-dynamic";

/** Every live file of a collection as one ZIP, or, for a recitation asked `?by=verse`, every verse. */
async function serve(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const byVerse = new URL(request.url).searchParams.get("by") === "verse";
  try {
    const album = await studioAlbum(id);
    const recitation = album && byVerse ? await studioRecitation(album.id) : null;
    if (!album || (byVerse && !recitation)) return refusal(404, "Not found");
    if (recitation) return sendZip(request, `${album.title}, by verse`, verseEntries(recitation));
    const names = namesInZip(album.files);
    return sendZip(
      request,
      album.title,
      album.files.map((file, i) => ({
        bucket: BUCKET,
        link: album.code,
        path: file.id,
        name: names[i] ?? file.filename,
        size: file.bytes,
        lastModified: new Date(file.created_at),
      })),
    );
  } catch (error) {
    console.error(`studio collection ${id}:`, error);
    return refusal(503, "Studio is unavailable. Try again.");
  }
}

export const GET = serve;
export const HEAD = serve;
