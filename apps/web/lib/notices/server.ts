import "server-only";

import { createWsClient, type WsClient } from "@ws/db";
import type { Notice } from "@ws/db/contract";
import { revalidateTag, unstable_cache } from "next/cache";
import { cache } from "react";
import { serverSupabaseEnv, supabaseEnv } from "../auth/env";
import { timedFetch } from "../db-fetch";

/** The site's cached read of its notices carries this tag; a dashboard save marks it stale. */
export const CACHE_TAG = "notices";
const HOUR = 60 * 60;

let client: WsClient | null = null;
const db = () => (client ??= createWsClient({ ...serverSupabaseEnv(), fetch: timedFetch }));

/**
 * What the dashboard calls once a notice is written, changed or retired. The read expires at once,
 * so the next visitor gets the change rather than the old strip while it refreshes.
 */
export const refreshNotices = () => revalidateTag(CACHE_TAG, { expire: 0 });

/**
 * The notices every visitor to the site sees, as a guest: the root layout's first paint, so a
 * strip is in the page rather than arriving after it. The browser reads them again for its own
 * reader (a member, a role) and keeps them current (`components/notices/notices.tsx`), so the
 * hour this is kept only bounds how long a page is served with an old one before the browser
 * corrects it. A failed read is no notices, never a failed page.
 */
export const siteNotices = cache(async (): Promise<Notice[]> => {
  try {
    return await unstable_cache(
      async () => {
        const { data, error } = await db().rpc("notices_for", { p_platform: "web" }, { get: true });
        if (error) throw new Error(`notices: ${error.message}`);
        return data as Notice[];
      },
      ["notices", supabaseEnv().url],
      { revalidate: HOUR, tags: [CACHE_TAG] },
    )();
  } catch (e) {
    console.error(e);
    return [];
  }
});
