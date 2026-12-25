import "server-only";

import { authClient, getViewer } from "../auth/server";
import { roleLabel } from "../dashboard/roles";

/**
 * Why the viewer may change a file or a collection, in words for its public page; null where they
 * may not. The database decides, by the same functions its edits ask, so the page never offers
 * what a save would refuse. Without an answer the page stands as anyone sees it.
 */
async function why(
  asked: (db: Awaited<ReturnType<typeof authClient>>, viewer: string) => Promise<string | null>,
): Promise<string | null> {
  try {
    const viewer = await getViewer();
    if (!viewer) return null;
    const own = await asked(await authClient(), viewer.id);
    return own === ROLE ? `Your ${roleLabel(viewer.role)} role covers all of Studio.` : own;
  } catch (error) {
    console.error("studio: who manages it", error);
    return null;
  }
}
/** Theirs by neither upload nor collection, so by what their role covers. */
const ROLE = "role";

export const managesFile = (file: { id: string; album: string | null }) =>
  why(async (db, viewer) => {
    const [edits, asset, album] = await Promise.all([
      db.rpc("studio_edits", { p_id: file.id }),
      db.from("studio_assets").select("uploaded_by").eq("id", file.id).maybeSingle(),
      file.album
        ? db.from("studio_albums").select("owner").eq("id", file.album).maybeSingle()
        : null,
    ]);
    if (edits.error) throw edits.error;
    if (!edits.data) return null;
    if (asset.data?.uploaded_by === viewer) return "You uploaded it.";
    return album?.data?.owner === viewer ? "It is in a collection you keep." : ROLE;
  });

export const managesAlbum = (id: string) =>
  why(async (db, viewer) => {
    const [keeps, album] = await Promise.all([
      db.rpc("studio_keeps", { p_album: id }),
      db.from("studio_albums").select("owner").eq("id", id).maybeSingle(),
    ]);
    if (keeps.error) throw keeps.error;
    if (!keeps.data) return null;
    return album.data?.owner === viewer ? "You keep it." : ROLE;
  });
