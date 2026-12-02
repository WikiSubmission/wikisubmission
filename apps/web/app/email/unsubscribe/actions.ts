"use server";

import { authClient } from "../../../lib/auth/server";

/**
 * What came of an unsubscribe: done; no such link (malformed, or one the database no longer
 * knows), which nothing will change by trying again; or failed, the database not reached or
 * refusing, which a try later may mend.
 */
export type Unsubscribed = "done" | "unknown" | "failed";

/**
 * Turns off the emails like the one the link came in (announcements, or the day's words) for
 * whoever the link's token names, signed in or not. The database keeps only the token's hash.
 */
export async function unsubscribe(token: string): Promise<Unsubscribed> {
  if (typeof token !== "string" || token.length < 32 || token.length > 128) return "unknown";
  try {
    const db = await authClient();
    const { data, error } = await db.rpc("unsubscribe_email", { p_token: token });
    if (error) {
      console.error("unsubscribe:", error);
      return "failed";
    }
    return data === true ? "done" : "unknown";
  } catch (error) {
    console.error("unsubscribe:", error);
    return "failed";
  }
}
