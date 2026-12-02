import "server-only";
import { createWsClient } from "@ws/db";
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
 * A work's row in the catalog by its slug, as a reader sees it, read once per request: the work's
 * layout, its metadata and its page all ask.
 */
export const workBySlug = cache(
  async (slug: string) =>
    await publicLibrary().from("library_catalog").select("*").eq("slug", slug).maybeSingle(),
);
