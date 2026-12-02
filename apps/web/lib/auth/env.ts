/**
 * The public Supabase values, or a message naming what is missing: the one place the web app
 * reads them, for the session clients, the data layer in the server and the browser, and the AI
 * calls, so a misconfigured deploy fails the same way wherever it is first asked.
 */
export function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set (the repository .env locally, build variables on the host).",
    );
  }
  return { url, key };
}

/**
 * The same values for the server's own anonymous reads, by the gateway on the host's private
 * network where the host names one (`SUPABASE_INTERNAL_URL`), so a render or a health probe does
 * not leave the server and come back through Cloudflare. Never for the session clients, whose
 * cookie name and sign-in redirects follow the public address, nor for an address a browser is
 * handed. The build has no such network and reads the public address.
 */
export function serverSupabaseEnv() {
  const env = supabaseEnv();
  const internal = process.env.SUPABASE_INTERNAL_URL;
  return internal ? { ...env, url: internal } : env;
}

/**
 * How the session cookies are set, by every client that writes them (the browser's, the server's,
 * the proxy's): only over HTTPS once deployed, and only on same-site navigations, which is what
 * keeps the sign-out form safe without a token of its own. No domain, so each stays on the host
 * that set it: a `.wikisubmission.org` cookie would also reach `backend.` and `ai.`. Not
 * server-only, so the browser and the proxy read the same policy.
 */
export const COOKIES = {
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
} as const;
