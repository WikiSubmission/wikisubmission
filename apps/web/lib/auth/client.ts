"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@ws/db";
import { COOKIES, supabaseEnv } from "./env";

let instance: ReturnType<typeof createBrowserClient<Database>> | null = null;

/**
 * The Supabase client in the browser, holding the session in cookies the server can read. Built
 * once per page. It rewrites the cookies whenever it refreshes the token, so it sets them as the
 * server does: without `COOKIES` a refresh drops the Secure flag.
 */
export function browserAuth() {
  if (!instance) {
    const { url, key } = supabaseEnv();
    instance = createBrowserClient<Database>(url, key, { cookieOptions: COOKIES });
  }
  return instance;
}

/** Keep every request in a guest import on the same account, even across a sign-out. */
export async function importToken(account: string): Promise<string | null> {
  const { data, error } = await browserAuth().auth.getSession();
  return !error && data.session?.user.id === account ? data.session.access_token : null;
}
