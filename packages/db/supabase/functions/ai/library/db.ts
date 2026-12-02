// The ai service's database clients. The service role is for what only the server may do: the
// indexer's writes, a search that reads private sources, keeping a page's account, the
// allowances and saved chats. Everything that is public reference data (verses, chapters,
// footnotes) is read as the site reads it, with the anon key, so a bug in those reads can reach
// nothing more than a browser can. Every call has a deadline, so a hung read fails rather than
// holding an answer.
import { connect, type Db, retrying, within } from "../../_shared/db.ts";
import { AiError } from "../errors.ts";

/** How long one call may take in the server, retries included. */
const SERVER_MS = 15_000;
/**
 * How long one call may take in a batch run: the indexer writes two hundred embeddings at a time,
 * and a writer uploads to Storage.
 */
export const BATCH_MS = 120_000;
/**
 * How a batch run waits out the gateway: a stack deploy on the host answers "no available
 * server" for about fifty seconds, and a run that reads two thousand works meets one sooner or
 * later. These pauses cover it; the server keeps the short default, since an answer cannot wait.
 */
const BATCH_BACKOFF_MS = [1_000, 4_000, 10_000, 20_000, 30_000];

const services = new Map<number, Db>();
let anon: Db | null = null;

/** The service role, its calls bounded by `ms`. It never leaves the server. */
export function serviceDb(ms = SERVER_MS): Db {
  const made = services.get(ms);
  if (made) return made;
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key)
    throw new AiError("config", "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  const db = connect(
    url,
    key,
    within(retrying(undefined, ms >= BATCH_MS ? BATCH_BACKOFF_MS : undefined), ms),
  );
  services.set(ms, db);
  return db;
}

/**
 * The anon role, for reference tables every reader may read. Reference reads always use it: the
 * handler refuses every call while the anon key is missing, so these reads never fall back to the
 * service role.
 */
export function publicDb(): Db {
  if (anon) return anon;
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !key) throw new AiError("config", "SUPABASE_URL and SUPABASE_ANON_KEY are required");
  anon = connect(url, key, within(retrying(), SERVER_MS));
  return anon;
}
