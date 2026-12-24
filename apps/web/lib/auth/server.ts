import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";
import { createServerClient } from "@supabase/ssr";
import { atLeast, type Database, linkHeaders, type Role } from "@ws/db";
import { site } from "@ws/site";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { avatarSrc } from "../avatars";
import { PROFILE_COLUMNS, profileName } from "../dashboard/profiles";
import { sessionFetch } from "../db-fetch";
import { COOKIES, supabaseEnv } from "./env";

export { COOKIES };

/**
 * Who is asking, as every server component and action sees them: the account, the profile the
 * trigger made for it, and its role. Null for a stranger. Read once per request.
 */
export interface Viewer {
  id: string;
  email: string | null;
  name: string;
  /** The picture shown for them: the one they chose, else the provider's, else none. */
  avatar: string | null;
  role: Role;
  /** When the trigger made their profile, which is when they first signed in. */
  since: string | null;
  /** How they sign in, as Auth names it: "apple", "google", or "email" for the local test account. */
  providers: string[];
  /** The community they belong to, by its id: a fact of their profile that grants no edit. */
  community: string | null;
  /**
   * The concerns they hold an edit grant in beyond their role (`contribution_grants`), which open
   * the dashboard's sections for them (`opens`); empty for a developer and above, who edit all.
   */
  concerns: string[];
  /**
   * Each grant they hold, with what it covers in words (`contribution_access`): "Communities,
   * United States", "Tucson". The trail's eye says from these what the viewer edits on a page.
   */
  grants: Array<{ concern: string; scope: string; title: string }>;
}

/**
 * A Supabase client that acts as the signed-in person, reading the session from the request's
 * cookies. Row-level security then decides what they see. Cookies are written back when a
 * token refreshes; a server component cannot write them, which is what proxy.ts is for.
 *
 * Inside `asAppToken` it acts as that token's person instead, which is how the one route that
 * serves the app's edits runs the dashboard's actions. Nowhere else is a token read: a page or
 * an action reached with an Authorization header is still judged by its cookies alone.
 */
export async function authClient(link?: string) {
  const token = appToken.getStore();
  if (token) return tokenClient(token, link);
  const { url, key } = supabaseEnv();
  const store = await cookies();
  return createServerClient<Database>(url, key, {
    cookieOptions: COOKIES,
    global: { fetch: sessionFetch, headers: linkHeaders(link) },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // A server component is rendering; the proxy refreshed the session already.
        }
      },
    },
  });
}

const bearerOf = (header: string | null) => header?.match(/^Bearer (.+)$/i)?.[1] ?? null;

/** The access token a request carries as the app sends it (`Authorization: Bearer`), or null. */
export function bearerToken(request: Request) {
  return bearerOf(request.headers.get("authorization"));
}

/** The app's token for the work under way, set by `asAppToken` alone. */
const appToken = new AsyncLocalStorage<string>();

/**
 * Runs `work` as the person an app's access token names: `authClient` and `getViewer` within it
 * act as them, and nothing outside it does. For a route that takes the token from its own
 * request (`bearerToken`) and calls code written for the site's cookies.
 */
export const asAppToken = <T>(token: string, work: () => Promise<T>): Promise<T> =>
  appToken.run(token, work);

const tokenClient = (token: string, link?: string) => {
  const { url, key } = supabaseEnv();
  return createServerClient<Database>(url, key, {
    cookies: { getAll: () => [], setAll: () => {} },
    global: {
      headers: { ...linkHeaders(link), Authorization: `Bearer ${token}` },
      fetch: sessionFetch,
    },
  });
};

/**
 * A Supabase client that acts as the person whose access token a request carries, as the app
 * sends it (`Authorization: Bearer`), with no cookies read or written. Null when the request
 * carries none; a token Auth does not accept is refused by the database's own checks.
 */
export function bearerClient(request: Request, link?: string) {
  const token = bearerToken(request);
  return token ? tokenClient(token, link) : null;
}

/**
 * Whether Auth failed to answer (unreachable, which the client reports as status 0, or a server
 * error) rather than refusing a token. A route the app calls answers the first with 503, so the
 * app keeps its session, and the second with 401, so it signs in again.
 */
export const authDown = (error: { status?: number | undefined } | null) =>
  error !== null && (!error.status || error.status >= 500);

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const db = await authClient();
  // A token client keeps no session of its own, so Auth is asked about the token itself.
  const {
    data: { user },
  } = await db.auth.getUser(appToken.getStore());
  if (!user) return null;
  const [{ data: profile }, held] = await Promise.all([
    db.from("profiles").select(PROFILE_COLUMNS).eq("id", user.id).maybeSingle(),
    db.rpc("contribution_access"),
  ]);
  const email = profile?.email ?? user.email ?? null;
  return {
    id: user.id,
    email,
    name: profileName({ display_name: profile?.display_name ?? null, email }),
    avatar: avatarSrc(profile ?? {}, supabaseEnv().url),
    role: profile?.role ?? "member",
    since: profile?.created_at ?? user.created_at ?? null,
    providers: (user.app_metadata?.providers as string[] | undefined) ?? [],
    community: profile?.community_id ?? null,
    concerns: [...new Set((held.data ?? []).map((g) => g.concern))],
    grants: (held.data ?? []).map((g) => ({ concern: g.concern, scope: g.scope, title: g.title })),
  };
});

/**
 * The viewer, or the way out: a stranger goes to sign in and comes back to `next`, else to the
 * address asked for, which proxy.ts forwards as `x-ws-path` since a layout cannot read its URL,
 * else to the dashboard. Sign-in passes the address through `safeNext`. A person below the role
 * sees the page as not found, since the sections they may open are the only ones they are shown.
 */
export async function requireViewer(minimum: Role = "member", next?: string) {
  const viewer = await getViewer();
  if (!viewer) {
    const back = next ?? (await headers()).get("x-ws-path") ?? site.dashboard;
    redirect(`${site.signIn}?next=${encodeURIComponent(back)}`);
  }
  if (!atLeast(viewer.role, minimum)) notFound();
  return viewer;
}
