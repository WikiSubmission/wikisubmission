import { createWsClient } from "@ws/db";
import { createQuran } from "@ws/quran";
import { supabaseEnv } from "../auth/env";
import { timedFetch } from "../db-fetch";

let instance: ReturnType<typeof createQuran> | null = null;

/**
 * The Quran layer in the browser, for live search from the reader's sidebar and the sheets a word
 * or a verse opens. The publishable key is public by design; row-level security decides access.
 * Built once per page. Its reads go through `timedFetch`, so a read whose connection drops on the
 * way (an idle one the proxy had closed) is sent once more rather than failing the sheet.
 */
export const browserQuran = () => {
  instance ??= createQuran(createWsClient({ ...supabaseEnv(), fetch: timedFetch }));
  return instance;
};
