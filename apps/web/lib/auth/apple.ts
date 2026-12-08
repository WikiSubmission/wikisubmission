import "server-only";

import { createPrivateKey, sign } from "node:crypto";

/** The app's Sign in with Apple settings, from the web service's variables, or null without them. */
function appleEnv() {
  const team = process.env.APPLE_TEAM_ID;
  const app = process.env.APPLE_APP_ID;
  const keyId = process.env.APPLE_SIGNIN_KEY_ID;
  const key = process.env.APPLE_SIGNIN_PRIVATE_KEY;
  if (!team || !app || !keyId || !key) return null;
  // A key kept on one line has its breaks written as \n.
  return { team, app, keyId, key: key.replace(/\\n/g, "\n") };
}

/** The client secret Apple asks for: a JWT signed with the team's key, good for five minutes. */
function clientSecret(env: NonNullable<ReturnType<typeof appleEnv>>): string {
  const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: "ES256", kid: env.keyId, typ: "JWT" })}.${b64({
    iss: env.team,
    iat: now,
    exp: now + 300,
    aud: "https://appleid.apple.com",
    sub: env.app,
  })}`;
  const signature = sign("sha256", Buffer.from(body), {
    key: createPrivateKey(env.key),
    dsaEncoding: "ieee-p1363",
  });
  return `${body}.${signature.toString("base64url")}`;
}

async function post(path: string, form: Record<string, string>) {
  return fetch(`https://appleid.apple.com/auth/${path}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form),
    signal: AbortSignal.timeout(10_000),
  });
}

/** How a revocation ended, so the caller can say so rather than assume it. */
export type AppleRevocation = "revoked" | "unconfigured" | "refused" | "failed";

/** Tries of the revoke itself; the code's exchange is tried once, since a code is good once. */
const REVOKE_TRIES = 3;

/**
 * Ends the app's Sign in with Apple link for the person deleting their account, as Apple asks of
 * an app that deletes accounts: the authorization code the app just asked Apple for is exchanged
 * for a refresh token, which is then revoked, so the app leaves their Apple ID's list. The revoke
 * is tried again on a network failure or a 5xx; Apple's refusal of the code is final. Answers how
 * it ended; every outcome but `revoked` is logged as `apple revoke failed`, the record an operator
 * searches for, with no token or code in it.
 */
export async function revokeApple(code: string): Promise<AppleRevocation> {
  const env = appleEnv();
  if (!env) {
    console.error(
      "apple revoke failed: APPLE_TEAM_ID, APPLE_APP_ID and the APPLE_SIGNIN_ key are not set",
    );
    return "unconfigured";
  }
  // The account is already gone by now, so a key that cannot sign is a failed revocation the
  // answer reports, never an error that reads as a failed deletion.
  let secret: string;
  try {
    secret = clientSecret(env);
  } catch (error) {
    console.error("apple revoke failed: the APPLE_SIGNIN_ key could not sign:", error);
    return "failed";
  }
  let token: string;
  try {
    const exchanged = await post("token", {
      client_id: env.app,
      client_secret: secret,
      code,
      grant_type: "authorization_code",
    });
    const tokens = (await exchanged.json().catch(() => ({}))) as {
      refresh_token?: string;
      error?: string;
    };
    if (!exchanged.ok || !tokens.refresh_token) {
      console.error("apple revoke failed: the code was refused:", tokens.error ?? exchanged.status);
      return "refused";
    }
    token = tokens.refresh_token;
  } catch (error) {
    console.error("apple revoke failed: the exchange did not answer:", error);
    return "failed";
  }
  for (let attempt = 1; attempt <= REVOKE_TRIES; attempt++) {
    try {
      const revoked = await post("revoke", {
        client_id: env.app,
        client_secret: secret,
        token,
        token_type_hint: "refresh_token",
      });
      if (revoked.ok) return "revoked";
      if (revoked.status < 500) {
        console.error("apple revoke failed: refused with", revoked.status);
        return "refused";
      }
      console.error(`apple revoke: ${revoked.status}, try ${attempt} of ${REVOKE_TRIES}`);
    } catch (error) {
      console.error(`apple revoke: try ${attempt} of ${REVOKE_TRIES}:`, error);
    }
    if (attempt < REVOKE_TRIES) await new Promise((r) => setTimeout(r, attempt * 1000));
  }
  console.error("apple revoke failed: no answer after", REVOKE_TRIES, "tries");
  return "failed";
}
