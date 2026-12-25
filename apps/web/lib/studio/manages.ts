import "server-only";

import { authClient, getViewer } from "../auth/server";

/**
 * Whether the viewer may change a file or a collection, for its public page. The database decides,
 * by the same functions its edits ask, so the page never offers what a save would refuse. Without
 * an answer the page stands as anyone sees it.
 */
async function may(
  asked: (
    db: Awaited<ReturnType<typeof authClient>>,
  ) => PromiseLike<{ data: boolean | null; error: unknown }>,
): Promise<boolean> {
  try {
    if (!(await getViewer())) return false;
    const { data, error } = await asked(await authClient());
    if (error) throw error;
    return data === true;
  } catch (error) {
    console.error("studio: who manages it", error);
    return false;
  }
}

/** Theirs by upload, by keeping its collection, or by their role. */
export const managesFile = (id: string) => may((db) => db.rpc("studio_edits", { p_id: id }));
/** Theirs by keeping it, or by their role. */
export const managesAlbum = (id: string) => may((db) => db.rpc("studio_keeps", { p_album: id }));
