import {
  createClient,
  type SupabaseClient,
  type SupabaseClientOptions,
} from "@supabase/supabase-js";
import type { Database } from "./types.gen.ts";

export {
  addressKey,
  callerAddress,
  callerKey,
  fromCloudflare,
  fromTunnel,
} from "../supabase/functions/_shared/contract/caller.ts";
export { COMMUNITY_ID, communityId } from "./community-id.ts";
export { codeOf, isUuid, namedBy } from "./ids.ts";
export {
  LIBRARY_FORMATS,
  LIBRARY_GAPS,
  type LibraryEntry,
  type LibraryExtras,
  type LibraryGap,
  type LibraryOutlineEntry,
  type LibrarySection,
  type LibraryShelf,
  type LibraryTile,
  libraryCounts,
  libraryCreditLine,
  libraryEntries,
  libraryFacets,
  libraryFound,
  libraryGap,
  libraryGapCounts,
  libraryLeaves,
  libraryOutline,
  librarySection,
  libraryShelves,
  librarySlug,
  libraryText,
  libraryWork,
  listedLibrary,
  recentLibrary,
  SHELF_CARD_LINES,
  SHELF_VISIBILITIES,
  type ShelfCardLine,
  type ShelfVisibility,
} from "./library.ts";
export { LIBRARY_MEDIA, libraryMedia } from "./library-media.ts";
export { buildCurrentPack, packManifest } from "./packs.ts";
export type { Database, Json } from "./types.gen.ts";
/**
 * The typed client every caller passes around. It is one class only while every workspace resolves
 * the same copy of supabase-js: the web app's Sentry brings @opentelemetry/api, an optional peer
 * of supabase-js, so this package depends on that API too, and pnpm links one copy rather than one
 * with the peer and one without, whose types do not agree.
 */
export type WsClient = SupabaseClient<Database>;

/** The row helper, so callers never spell out the Database generic. */
type Tables = Database["public"]["Tables"];
export type Row<T extends keyof Tables> = Tables[T]["Row"];

/** What a database function returns, row by row for one that returns a table. */
type Functions = Database["public"]["Functions"];
export type Returns<F extends keyof Functions> = Functions[F]["Returns"];

interface WsClientOptions {
  url: string;
  key: string;
  /** The caller's own fetch, to give its requests a timeout or a retry. */
  fetch?: NonNullable<NonNullable<SupabaseClientOptions<"public">["global"]>["fetch"]>;
  /**
   * A key for one database role (a JWT naming it), sent as the bearer while `key` stays the
   * gateway's apikey, so a server can act as a role narrower than the service role.
   */
  bearer?: string;
  /**
   * What the address being read names (an id, a code or a slug). An unlisted item is read only
   * by a request that names it here (`link_opens` in the database), so lists never hold it.
   */
  link?: string;
}

/** The header naming what a link names. A name no header can carry is left off. */
export const linkHeaders = (link: string | undefined): Record<string, string> =>
  link && /^[\w-]+$/u.test(link) ? { "x-ws-link": link } : {};

/**
 * Builds the data clients. The web app's auth clients (lib/auth/client.ts, lib/auth/server.ts,
 * proxy.ts) come from @supabase/ssr instead. Apps pass their own env values in; this package
 * never reads process.env, so it works in Next.js server components, route handlers, edge, and
 * scripts alike.
 *
 * The client reads with a key and never holds a person's session, which the auth helpers in each
 * app keep. Outside a browser, an auth client that refreshes tokens starts a timer that never
 * stops and keeps the client alive, so a client made per request would never be freed.
 */
export function createWsClient({ url, key, fetch, bearer, link }: WsClientOptions): WsClient {
  if (!url || !key) {
    throw new Error("createWsClient: url and key are required");
  }
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      ...(fetch ? { fetch } : {}),
      headers: {
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
        ...linkHeaders(link),
      },
    },
  });
}

export { isReligion, RELIGIONS, religionLabel } from "./religions.ts";
export { atLeast, isRole, ROLES, type Role } from "./roles.ts";
