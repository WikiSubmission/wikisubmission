import { refusal } from "../../../../../lib/library/files";
import { studioFile, studioRecitation } from "../../../../../lib/studio/catalog";
import { sendZip, verseEntries } from "../../../zip";

export const dynamic = "force-dynamic";

/** Every verse of a recitation's sura, a file each, as one ZIP. */
async function serve(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const file = await studioFile(id);
    const recitation = file && (await studioRecitation(file.id));
    if (!file || !recitation) return refusal(404, "Not found");
    return sendZip(request, `${file.title}, by verse`, verseEntries(recitation));
  } catch (error) {
    console.error(`studio verses ${id}:`, error);
    return refusal(503, "Studio is unavailable. Try again.");
  }
}

export const GET = serve;
export const HEAD = serve;
