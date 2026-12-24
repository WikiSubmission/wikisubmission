import { site } from "@ws/site";

/**
 * Where to go after signing in, taken from the `next` query and kept on this site. A value is
 * resolved against a stand-in origin and accepted only when it stays there: "//host" and
 * "/\host" both leave (the URL parser reads a backslash as a slash), a scheme leaves, and so
 * does anything with whitespace. What comes back is the path, query and hash, never a host. The
 * parser folds dot segments as it resolves, so "/.//host" comes back as "//host", which a
 * browser reads as a host again: a path that comes back with two slashes at its head is
 * refused, whichever host it names, the stand-in's own included.
 */
const STAND_IN = "https://next.invalid";

/**
 * The pages that send a person on to `next` themselves: sign-in, which redirects a signed-in
 * visitor, and the auth routes. Going on to one of them loops, so they are never a destination.
 */
const SENDS_ON = [site.signIn, "/auth"];

export function safeNext(value: string | null | undefined, fallback: string = site.dashboard) {
  if (!value?.startsWith("/") || /[\\\s]/.test(value)) return fallback;
  let path: string;
  let kept: string;
  try {
    const url = new URL(value, STAND_IN);
    if (url.origin !== STAND_IN) return fallback;
    path = decodeURIComponent(url.pathname).replace(/\/+$/, "");
    kept = `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
  if (kept.startsWith("//")) return fallback;
  if (SENDS_ON.some((p) => path === p || path.startsWith(`${p}/`))) return fallback;
  return kept;
}

/**
 * Where a sign-in lands before `next`: the welcome, which asks an account that has not given its
 * religion for it (and a Submitter for their community), and otherwise sends them straight on.
 */
export const WELCOME_PATH = `${site.signIn}/welcome`;

/** The welcome on the way to `next`, a step of it named where one is. */
export const welcomeHref = (next: string, step?: "community") =>
  `${WELCOME_PATH}?${step ? `step=${step}&` : ""}next=${encodeURIComponent(next)}`;

/**
 * Why a sign-in was asked for, as a link names it: a closed set, so the sign-in page words it
 * itself and no words ride in the address. The page names what it is about from `next`.
 */
export const SIGN_IN_REASONS = ["manage", "suggest", "community"] as const;
export type SignInReason = (typeof SIGN_IN_REASONS)[number];

export const isSignInReason = (value: unknown): value is SignInReason =>
  SIGN_IN_REASONS.includes(value as SignInReason);

/** Sign-in on the way back to `next`, saying why where a reason is named. */
export const signInHref = (next: string, reason?: SignInReason) =>
  `${site.signIn}?next=${encodeURIComponent(next)}${reason ? `&for=${reason}` : ""}`;
