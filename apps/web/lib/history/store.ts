import { browserAuth } from "../auth/client";
import { supabaseEnv } from "../auth/env";
import { localStore } from "../storage";
import {
  capGuest,
  HISTORY_KEY,
  PAUSED_KEY,
  PAUSED_PREFERENCE,
  parseGuestHistory,
  type SearchEntry,
  type Visit,
} from ".";

/*
 * Where history is kept, for the provider that counts it: a guest's in this browser, an account's
 * in `reading_history`, `search_history` and its preferences. The provider holds the state and
 * decides which of the two a change goes to.
 */

/** How many of each the view reads of the account's. */
const READ_VISITS = 500;
const READ_SEARCHES = 300;

export function readGuest() {
  return localStore.read(HISTORY_KEY, parseGuestHistory);
}

/** A browser that refuses storage keeps this visit's history for the visit alone. */
export function writeGuest(visits: readonly Visit[], searches: readonly SearchEntry[]) {
  if (visits.length || searches.length)
    localStore.writeJson(HISTORY_KEY, capGuest({ visits, searches }));
  else localStore.remove(HISTORY_KEY);
}

export function readGuestPaused() {
  return localStore.read(PAUSED_KEY, (raw) => raw === "true");
}

/** Kept for this visit alone where the browser refuses storage. */
export function writeGuestPaused(on: boolean) {
  if (on) localStore.write(PAUSED_KEY, "true");
  else localStore.remove(PAUSED_KEY);
}

/** The account's visits, searches and pause; null where the read failed. */
export async function readAccount() {
  const db = browserAuth();
  const [visits, searches, paused] = await Promise.all([
    db
      .from("reading_history")
      .select("id, kind, ref, started_at, last_at, seconds, progress, reached, began, listened")
      .order("last_at", { ascending: false })
      .limit(READ_VISITS),
    db
      .from("search_history")
      .select("id, query, scope, searched_at, opened")
      .order("searched_at", { ascending: false })
      .limit(READ_SEARCHES),
    db.from("preferences").select("value").eq("key", PAUSED_PREFERENCE).maybeSingle(),
  ]);
  if (visits.error || searches.error) return null;
  return {
    visits: (visits.data ?? []) as Visit[],
    searches: (searches.data ?? []) as SearchEntry[],
    paused: paused.data?.value === true,
  };
}

const readingArgs = (v: Visit) => ({
  p_id: v.id,
  p_kind: v.kind,
  p_ref: v.ref,
  p_started_at: v.started_at,
  p_last_at: v.last_at,
  p_seconds: v.seconds,
  ...(v.progress === null ? {} : { p_progress: v.progress }),
  ...(v.reached === null ? {} : { p_reached: v.reached }),
  ...(v.began === null ? {} : { p_began: v.began }),
  p_listened: v.listened,
  p_client: "web",
});

const searchArgs = (s: SearchEntry) => ({
  p_id: s.id,
  p_query: s.query,
  p_scope: s.scope,
  p_searched_at: s.searched_at,
  ...(s.opened ? { p_opened: s.opened } : {}),
  p_client: "web",
});

/** The most entries one batch carries (`record_history_batch`'s own most). */
export const GUEST_BATCH = 500;

/**
 * A guest's history sent up to the account, a batch of `GUEST_BATCH` at a time, each entry under
 * its own id; what is left is what did not arrive, for the next sign-in to send. An entry the
 * account answered for is not left, whether kept, refused (removed, cleared, or history paused,
 * which keeps none) or invalid. A batch that failed in transit is left whole, and the batches
 * after it are not sent, so a guest's history is never sent past what failed.
 */
export async function recordGuest(guest: {
  visits: readonly Visit[];
  searches: readonly SearchEntry[];
}): Promise<{ visits: Visit[]; searches: SearchEntry[] }> {
  const db = browserAuth();
  const entries = [
    ...guest.visits.map((v) => ({ visit: v })),
    ...guest.searches.map((s) => ({ search: s })),
  ];
  for (let at = 0; at < entries.length; at += GUEST_BATCH) {
    const batch = entries.slice(at, at + GUEST_BATCH);
    const visits = batch.flatMap((e) => ("visit" in e ? [e.visit] : []));
    const searches = batch.flatMap((e) => ("search" in e ? [e.search] : []));
    const { error } = await db
      .rpc("record_history_batch", {
        p_visits: visits.map(batchVisit),
        p_searches: searches.map(batchSearch),
      })
      .then(
        (r) => r,
        (e: unknown) => ({ error: e }),
      );
    if (error) {
      const left = entries.slice(at);
      return {
        visits: left.flatMap((e) => ("visit" in e ? [e.visit] : [])),
        searches: left.flatMap((e) => ("search" in e ? [e.search] : [])),
      };
    }
  }
  return { visits: [], searches: [] };
}

const batchVisit = (v: Visit) => ({
  id: v.id,
  kind: v.kind,
  ref: v.ref,
  started_at: v.started_at,
  last_at: v.last_at,
  seconds: v.seconds,
  progress: v.progress,
  reached: v.reached,
  began: v.began,
  listened: v.listened,
  client: "web",
});

const batchSearch = (s: SearchEntry) => ({
  id: s.id,
  query: s.query,
  scope: s.scope,
  searched_at: s.searched_at,
  opened: s.opened,
  client: "web",
});

/** A request to the database that outlives the page, for the sends as it goes away. */
function beacon(token: string | null, fn: string, args: Record<string, unknown>) {
  if (!token) return;
  try {
    const { url, key } = supabaseEnv();
    void fetch(`${url}/rest/v1/rpc/${fn}`, {
      method: "POST",
      keepalive: true,
      headers: {
        apikey: key,
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(args),
    }).catch(() => undefined);
  } catch {
    // Nothing to do: the next send carries the same totals.
  }
}

/** A visit kept in the account. A failed send is no loss: the next carries the same totals under the same id. */
export function recordReading(v: Visit) {
  void browserAuth()
    .rpc("record_reading", readingArgs(v))
    .then(undefined, () => undefined);
}

/** A visit kept in the account as the page goes away, under the session's `token`. */
export function recordReadingLeaving(token: string | null, v: Visit) {
  beacon(token, "record_reading", readingArgs(v));
}

export function recordSearch(entry: SearchEntry) {
  void browserAuth()
    .rpc("record_search", searchArgs(entry))
    .then(undefined, () => undefined);
}

/** Forgets a list or both in the account since a moment, or all of it; false where it was not. */
export async function forgetAccount(what: "reading" | "searches" | "all", since: Date | null) {
  const { error } = await browserAuth()
    .rpc("forget_history", {
      p_what: what,
      ...(since ? { p_since: since.toISOString() } : {}),
    })
    .then(
      (r) => r,
      (e: unknown) => ({ error: e }),
    );
  return !error;
}

/** Forgets one entry in the account; false where it was not. */
export async function forgetAccountEntry(what: "reading" | "searches", entry: string) {
  const { error } = await browserAuth()
    .rpc("forget_history_entry", { p_what: what, p_id: entry })
    .then(
      (r) => r,
      (error: unknown) => ({ error }),
    );
  return !error;
}

/** Pauses or resumes the account's history; false where the setting was not kept. */
export async function setAccountPaused(on: boolean) {
  const { error } = await browserAuth()
    .rpc("set_preference", { p_key: PAUSED_PREFERENCE, p_value: on })
    .then(
      (r) => r,
      (e: unknown) => ({ error: e }),
    );
  return !error;
}
