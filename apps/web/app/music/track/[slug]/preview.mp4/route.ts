import { track } from "../../../../../lib/music/catalog";
import { previewHref, previewKey } from "../../../../../lib/music/preview";
import { previewFile } from "../../../../../lib/music/preview-file";
import { servePreview } from "../../../../../lib/previews";

type Props = { params: Promise<{ slug: string }> };

/** A track's preview, which a messenger plays where the track's link is posted. */
async function serve(request: Request, { params }: Props) {
  const { slug } = await params;
  const read = async () => {
    const t = await track(slug);
    return t && previewHref(t) ? t : null;
  };
  const asked = await read();
  return servePreview(request, {
    what: slug,
    key: async () => {
      const now = await read();
      return now && previewKey(now);
    },
    file: async () => asked && previewFile(asked),
  });
}

export { serve as GET, serve as HEAD };
