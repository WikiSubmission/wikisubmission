import { site } from "@ws/site";
import { NextResponse } from "next/server";
import { safeNext, welcomeHref } from "../../../lib/auth/next";
import { publicOrigin } from "../../../lib/auth/origin";
import { authClient } from "../../../lib/auth/server";

/** The kinds of link the admin API makes; the same names Auth uses. */
type EmailOtpType = "signup" | "invite" | "magiclink" | "recovery" | "email_change" | "email";

/**
 * Where a provider sends the person back. The code in the query becomes a session in cookies,
 * then they continue to where they were going, by way of the welcome, which asks an account that
 * has not given its religion for it. A link made by the admin API (tests, recovery)
 * arrives with a token hash instead and takes the same path.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const origin = publicOrigin(request);
  const next = safeNext(searchParams.get("next"));
  const db = await authClient();
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const { error } = code
    ? await db.auth.exchangeCodeForSession(code)
    : tokenHash && type
      ? await db.auth.verifyOtp({ token_hash: tokenHash, type })
      : { error: new Error("The link carried no code") };

  if (error) {
    // The reason goes to the log, not the address bar: the sign-in page only asks whether there
    // was one.
    console.error(`auth callback: ${error.message}`);
    const to = new URL(site.signIn, origin);
    to.searchParams.set("error", code ? "exchange" : "link");
    to.searchParams.set("next", next);
    return NextResponse.redirect(to);
  }
  return NextResponse.redirect(new URL(welcomeHref(next), origin));
}
