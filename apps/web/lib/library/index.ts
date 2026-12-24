import "server-only";
import { createWsClient, libraryShelves } from "@ws/db";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { serverSupabaseEnv, supabaseEnv } from "../auth/env";
import { timedFetch } from "../db-fetch";

/** Public pages read as anon even when the reader is signed in to the dashboard. */
export const publicLibrary = (link?: string) =>
  createWsClient({ ...serverSupabaseEnv(), fetch: timedFetch, ...(link && { link }) });

/**
 * The tag every cached read of the Library carries: the shelves the search scopes read and the
 * front page's rows. The dashboard's Library saves refresh it.
 */
export const LIBRARY_TAG = "library";

/** Local and production previews share Next's disk cache when run from the same checkout. */
export function cachedLibrary<T>(name: string, read: () => Promise<T>, revalidate: number) {
  return () =>
    unstable_cache(read, [name, supabaseEnv().url], { revalidate, tags: [LIBRARY_TAG] })();
}

/**
 * The shelves as a reader sees them, kept an hour under the Library's tag, so a dashboard save
 * shows at once. The root layout's search scopes and every Library page's bar ask, prefetches
 * included, so a read per request was a database read for each.
 */
export const libraryShelvesKept = cachedLibrary(
  "library-shelves",
  () => libraryShelves(publicLibrary()),
  3600,
);

/**
 * A work's row in the catalog by its slug, as a reader sees it, read once per request: the work's
 * layout, its metadata and its page all ask.
 */
export const workBySlug = cache(
  async (slug: string) =>
    await publicLibrary(slug).from("library_catalog").select("*").eq("slug", slug).maybeSingle(),
);
