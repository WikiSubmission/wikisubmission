import { servePreview } from "../../../../../lib/previews";
import { studioFile } from "../../../../../lib/studio/catalog";
import { previewKey, previewSize } from "../../../../../lib/studio/preview";
import { previewFile } from "../../../../../lib/studio/preview-file";

type Props = { params: Promise<{ id: string }> };

/** A live clip's preview, which a messenger plays where the clip's link is posted. */
async function serve(request: Request, { params }: Props) {
  const { id } = await params;
  const read = async () => {
    const file = await studioFile(id);
    return file && previewSize(file) ? file : null;
  };
  const asked = await read();
  return servePreview(request, {
    what: `studio ${id}`,
    key: async () => {
      const now = await read();
      return now && previewKey(now);
    },
    file: async () => asked && previewFile(asked),
  });
}

export { serve as GET, serve as HEAD };
