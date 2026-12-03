import "server-only";
import { createWsClient, libraryShelves } from "@ws/db";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { serverSupabaseEnv } from "../auth/env";
import { timedFetch } from "../db-fetch";

/** Public pages read as anon even when the reader is signed in to the dashboard. */
export const publicLibrary = () => createWsClient({ ...serverSupabaseEnv(), fetch: timedFetch });

/**
 * The tag every cached read of the Library carries: the shelves the search scopes read and the
 * front page's rows. The dashboard's Library saves refresh it.
 */
export const LIBRARY_TAG = "library";

/**
 * The shelves as a reader sees them, kept an hour under the Library's tag, so a dashboard save
 * shows at once. The root layout's search scopes and every Library page's bar ask, prefetches
 * included, so a read per request was a database read for each.
 */
export const libraryShelvesKept = () =>
  unstable_cache(() => libraryShelves(publicLibrary()), ["library-shelves"], {
    revalidate: 3600,
    tags: [LIBRARY_TAG],
  })();

/**
 * A work's row in the catalog by its slug, as a reader sees it, read once per request: the work's
 * layout, its metadata and its page all ask.
 */
export const workBySlug = cache(
  async (slug: string) =>
    await publicLibrary().from("library_catalog").select("*").eq("slug", slug).maybeSingle(),
);
