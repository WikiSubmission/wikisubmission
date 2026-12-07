import { createWsClient } from "@ws/db";
import { serverSupabaseEnv } from "../auth/env";
import { timedFetch } from "../db-fetch";

/**
 * Where a book edition's file is kept, by its key, or null when none is built under it. Read on
 * each request and never cached: a publish replaces the file and its row together, and the old
 * file is swept, so a remembered row would point at nothing. On its own, apart from the reader's
 * cached reads, so the route that serves the file loads nothing else.
 */
export async function getEdition(key: string) {
  const db = createWsClient({ ...serverSupabaseEnv(), fetch: timedFetch });
  const { data, error } = await db
    .from("quran_editions")
    .select("storage_path, file_hash, size_bytes")
    .eq("key", key)
    .maybeSingle();
  if (error) throw error;
  return data;
}
