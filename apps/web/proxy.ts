import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { COOKIES, supabaseEnv } from "./lib/auth/env";
import { namedById } from "./lib/dashboard/addresses";
import { sessionFetch } from "./lib/db-fetch";
import { BASE } from "./lib/reader/href";
import { KEPT, keptAction } from "./lib/reader/page-cache";
import { MODE_COOKIE } from "./lib/reader/params";

/**
 * Keeps a signed-in person signed in: on every page request that carries a session cookie, the
 * token is refreshed and the new cookies are written to the response. A request without one
 * passes straight through, so readers never pay for this. Pages read the session with
 * lib/auth/server.ts. This file, the browser client (lib/auth/client.ts) and the auth routes write
 * it, all with `COOKIES` from lib/auth/env.ts.
 *
 * Every request also carries its own address on to the server as `x-ws-path`. A layout cannot
 * read the URL, and the dashboard's sends a stranger to sign in before any page's gate runs, so
 * `requireViewer` reads the address there to bring them back to the page they asked for.
 *
 * A dashboard record asked for by its id goes on to its code (`lib/dashboard/addresses.ts`), here
 * because a page would have to say so after it had begun to stream.
 *
 * A Quran page whose address carries what its server render reads is served from another form of
 * it, and the address in the browser stays (`lib/reader/page-cache.ts`): one translation, or a
 * sura's layout, from its kept form, rendered once and read from the cache after; anything else
 * from its live form, rendered per request and never kept. A sura whose address names no mode is
 * served in the one the reader last chose (`MODE_COOKIE`), so it never paints in another first.
 */
/**
 * Next keeps a rewrite on the server only when its origin is the one built from the host the
 * server listens on, and its adapter writes a loopback address (127.x, ::1) as `localhost`, so on
 * a server bound to one every Quran rewrite looks foreign and is proxied back to the server until
 * it times out. Nothing here can undo the adapter's spelling, so such a server fails at once and
 * says why; the image listens on 0.0.0.0 and local runs on `localhost`, which both match.
 */
const LOOPBACK_BIND = /^(?:127(?:\.\d{1,3}){3}|::1|\[::1\])$/.test(process.env.HOSTNAME ?? "");
const LOOPBACK_REFUSAL =
  "HOSTNAME is a loopback address, where the Quran's rewrites cannot stay on the server: listen on localhost or 0.0.0.0 (apps/web/proxy.ts)";

export async function proxy(request: NextRequest) {
  const kept = keptAction(request.nextUrl, request.cookies.get(MODE_COOKIE)?.value);
  // On the request's own origin. A rewrite keeps the query, Next's own marks in it included: the
  // live form reads it, the kept one reads its key.
  if (kept && LOOPBACK_BIND) throw new Error(LOOPBACK_REFUSAL);
  const at = (path: string, search = request.nextUrl.search) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = search;
    return url;
  };
  if (kept?.kind === "redirect") {
    const to = new URL(kept.href, request.nextUrl);
    return NextResponse.redirect(at(to.pathname, to.search));
  }
  // A kept or live form asked for by its path is the reader's 404: the front page's kept form under a key
  // no address makes.
  const target =
    kept?.kind === "rewrite"
      ? at(kept.path, kept.own)
      : kept?.kind === "missing"
        ? at(`${BASE}/${KEPT}/${KEPT}`, "")
        : null;
  const forward = () => {
    const headers = new Headers(request.headers);
    headers.set("x-ws-path", `${request.nextUrl.pathname}${request.nextUrl.search}`);
    const response = target
      ? NextResponse.rewrite(target, { request: { headers } })
      : NextResponse.next({ request: { headers } });
    // A page in the reader's own mode answers for that reader, not for its address: a shared
    // cache that kept it would hand everyone that mode.
    if (kept?.kind === "rewrite" && kept.own)
      response.headers.set("Cache-Control", "private, no-store");
    return response;
  };
  const hasSession = request.cookies.getAll().some((c) => c.name.startsWith("sb-"));
  if (!hasSession) return forward();
  let env: ReturnType<typeof supabaseEnv>;
  try {
    env = supabaseEnv();
  } catch {
    return forward();
  }

  let response = forward();
  const supabase = createServerClient(env.url, env.key, {
    cookieOptions: COOKIES,
    global: { fetch: sessionFetch },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        // After the request's cookies change, so the page renders with the refreshed session.
        response = forward();
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
        // A kept page says the edge may keep it; with one reader's session in it, nothing may.
        // Next leaves a Cache-Control already on the response as it is.
        response.headers.set("Cache-Control", "private, no-store");
      },
    },
  });
  // Refreshes the session when its token has run out, then checks the token's claims: against the
  // project's public keys when Auth signs with asymmetric keys, so no round trip is made, or with
  // Auth itself when it signs with a shared secret, as getUser would.
  await supabase.auth.getClaims();
  const named = namedById(`${request.nextUrl.pathname}${request.nextUrl.search}`);
  if (!named || request.method !== "GET") return response;
  const { data } = await supabase
    .from(named.table)
    .select("code")
    .eq("id", named.id)
    .maybeSingle<{ code: string }>();
  // Unread, by the viewer's rule or a failure, it is the page's to answer.
  if (!data) return response;
  const [path = "", search = ""] = named.at(data.code).split("?");
  const onward = NextResponse.redirect(at(path, search && `?${search}`), 308);
  for (const cookie of response.cookies.getAll()) onward.cookies.set(cookie);
  onward.headers.set("Cache-Control", "private, no-store");
  return onward;
}

/*
 * Under a shared-secret signing key each refresh is a round trip to Auth, so it runs only where a
 * session can matter. Static files, the web app manifest, the link cards, the document figures,
 * Studio's file links and the health checks carry nothing a session changes. Router prefetches still come through:
 * the dashboard's layout reads the session above its loading boundary, so a prefetch with a
 * stale token would carry a redirect to sign in.
 *
 * Under `/quran` only a figure's own address is left out, whatever a path ends in. The sura and
 * appendix routes keep whatever they render, so a path the proxy never saw would be kept as a
 * page: every other path there has to pass `keptAction` first (`lib/reader/page-cache.ts`), and
 * a test beside it holds this pattern to that.
 */
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|og$|health(?:/jobs)?$|quran/figures/[^/]+$|studio/raw/|(?!quran/).*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|txt|xml)$).*)",
  ],
};
