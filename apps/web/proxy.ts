import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { COOKIES, supabaseEnv } from "./lib/auth/env";
import { timedFetch } from "./lib/db-fetch";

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
 */
export async function proxy(request: NextRequest) {
  const forward = () => {
    const headers = new Headers(request.headers);
    headers.set("x-ws-path", `${request.nextUrl.pathname}${request.nextUrl.search}`);
    return NextResponse.next({ request: { headers } });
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
    global: { fetch: timedFetch },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        // After the request's cookies change, so the page renders with the refreshed session.
        response = forward();
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  // Refreshes the session when its token has run out, then checks the token's claims: against the
  // project's public keys when Auth signs with asymmetric keys, so no round trip is made, or with
  // Auth itself when it signs with a shared secret, as getUser would.
  await supabase.auth.getClaims();
  return response;
}

/*
 * Under a shared-secret signing key each refresh is a round trip to Auth, so it runs only where a
 * session can matter. Static files, the web app manifest, the link cards, the document figures
 * and the health checks carry nothing a session changes. Router prefetches still come through:
 * the dashboard's layout reads the session above its loading boundary, so a prefetch with a
 * stale token would carry a redirect to sign in.
 */
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|og$|health(?:/jobs)?$|quran/figures/|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|txt|xml)$).*)",
  ],
};
