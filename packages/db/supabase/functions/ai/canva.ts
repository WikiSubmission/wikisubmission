// The Canva account the Graphics tool draws with. Canva's image generation is asked as a person,
// so a drawing spends that person's own AI allowance: a developer connects their account once on
// the site (authorization code with PKCE), and this keeps what Canva answered with. The access
// token lasts hours; the refresh token is spent each time it is used and answered with the next,
// so the pair lives in the database (`canva_connection`, one row), replaced at every refresh, and
// never in a variable. It is sealed with a key made from CANVA_CLIENT_SECRET, which the database
// never holds: a dump of the row alone signs in to nothing, and a new client secret simply reads
// as not connected. The app's id and secret are CANVA_CLIENT_ID and CANVA_CLIENT_SECRET.

import { decodeBase64, encodeBase64 } from "@std/encoding/base64";
import {
  CANVA_CALLBACK_PATH,
  CANVA_CONNECT_PATH,
  type CanvaAuthorizeInput,
  type CanvaConnectInput,
} from "../_shared/contract/index.ts";
import { AiError } from "./errors.ts";
import { serviceDb } from "./library/db.ts";

const AUTHORIZE = "https://www.canva.com/api/oauth/authorize";
const TOKEN = "https://api.canva.com/rest/v1/oauth/token";
/** What image generation asks of a person's token. */
const SCOPE = "asset:write";
/** How long a sign-in or a refresh may take; it is one small call. */
const TOKEN_MS = 15_000;
/** A token this close to lapsing is replaced first, since a drawing takes a minute or two. */
const MARGIN_MS = 5 * 60_000;

/** What Canva gave: the token a call carries, when it lapses, and the one that buys the next. */
export interface CanvaTokens {
  access: string;
  until: number;
  refresh: string;
}

function app(): { id: string; secret: string } {
  const id = Deno.env.get("CANVA_CLIENT_ID")?.trim();
  const secret = Deno.env.get("CANVA_CLIENT_SECRET")?.trim();
  if (!id || !secret)
    throw new AiError("config", "CANVA_CLIENT_ID and CANVA_CLIENT_SECRET are not set");
  return { id, secret };
}

const encoder = new TextEncoder();

/** The sealing key: the client secret under its own label, so the secret itself is never the key. */
async function sealKey(secret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(`canva connection\n${secret}`),
  );
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

/** The tokens as the row keeps them: a fresh nonce, then the ciphertext, in base64. */
export async function seal(tokens: CanvaTokens, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await sealKey(secret),
    encoder.encode(JSON.stringify(tokens)),
  );
  const out = new Uint8Array(iv.length + sealed.byteLength);
  out.set(iv);
  out.set(new Uint8Array(sealed), iv.length);
  return encodeBase64(out);
}

/** The tokens a row keeps, or null when this secret did not seal it or it is not such a row. */
export async function unseal(sealed: string, secret: string): Promise<CanvaTokens | null> {
  try {
    const bytes = decodeBase64(sealed);
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes.slice(0, 12) },
      await sealKey(secret),
      bytes.slice(12),
    );
    const read = JSON.parse(new TextDecoder().decode(plain)) as Partial<CanvaTokens>;
    return typeof read.access === "string" &&
      typeof read.refresh === "string" &&
      typeof read.until === "number"
      ? { access: read.access, until: read.until, refresh: read.refresh }
      : null;
  } catch {
    return null;
  }
}

/**
 * Where a developer's browser goes to let the app draw as them. The site makes the verifier and
 * the state, keeps them, and sends the challenge here, since only the service knows the app's id.
 */
export function canvaAuthorizeUrl(input: CanvaAuthorizeInput): { url: string } {
  const url = new URL(AUTHORIZE);
  url.search = new URLSearchParams({
    code_challenge: input.challenge,
    code_challenge_method: "S256",
    scope: SCOPE,
    response_type: "code",
    client_id: app().id,
    state: input.state,
    redirect_uri: input.redirect,
  }).toString();
  return { url: url.toString() };
}

/** A text of URL-safe characters within Canva's bounds for a verifier, a challenge or a state. */
const token = (value: unknown, least: number): value is string =>
  typeof value === "string" && value.length >= least && /^[A-Za-z0-9._~-]{1,512}$/.test(value);

/** The site's callback, on https or on the machine a developer runs it on; Canva checks the rest. */
function readRedirect(value: unknown): string {
  let url: URL | null = null;
  try {
    url = typeof value === "string" ? new URL(value) : null;
  } catch {
    url = null;
  }
  const local = url?.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/.test(url.hostname);
  if (!url || url.pathname !== CANVA_CALLBACK_PATH || url.search || url.hash)
    throw new AiError("input", `redirect is the site's ${CANVA_CALLBACK_PATH}`);
  if (url.protocol !== "https:" && !local) throw new AiError("input", "redirect is https");
  return url.toString();
}

/** Reads `{ redirect, challenge, state }`. */
export function readAuthorizeInput(body: unknown): CanvaAuthorizeInput {
  const b = (body ?? {}) as Record<string, unknown>;
  if (!token(b.challenge, 43)) throw new AiError("input", "challenge is required");
  if (!token(b.state, 16)) throw new AiError("input", "state is required");
  return { redirect: readRedirect(b.redirect), challenge: b.challenge, state: b.state };
}

/** Reads `{ redirect, code, verifier }`. */
export function readConnectInput(body: unknown): CanvaConnectInput {
  const b = (body ?? {}) as Record<string, unknown>;
  if (typeof b.code !== "string" || !b.code || b.code.length > 4096)
    throw new AiError("input", "code is required");
  if (!token(b.verifier, 43)) throw new AiError("input", "verifier is required");
  return { redirect: readRedirect(b.redirect), code: b.code, verifier: b.verifier };
}

/** What Canva's token endpoint refused, as far as this reads it. */
interface Refusal {
  status: number;
  code: string;
  detail: string;
}

/** One call to Canva's token endpoint: the tokens, or what it refused. */
async function grant(body: Record<string, string>): Promise<CanvaTokens | Refusal> {
  const { id, secret } = app();
  const res = await fetch(TOKEN, {
    method: "POST",
    headers: {
      authorization: `Basic ${btoa(`${id}:${secret}`)}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(body),
    signal: AbortSignal.timeout(TOKEN_MS),
  }).catch((error) => {
    throw new AiError("upstream", `canva token: ${String(error)}`);
  });
  if (!res.ok) {
    const detail = await res.text();
    let code = "";
    try {
      code = String((JSON.parse(detail) as { code?: unknown }).code ?? "");
    } catch {
      code = "";
    }
    return { status: res.status, code, detail: detail.slice(0, 300) };
  }
  const answer = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };
  if (!answer.access_token || !answer.refresh_token)
    throw new AiError("shape", "canva answered without its tokens");
  return {
    access: answer.access_token,
    until: Date.now() + (answer.expires_in ?? 3600) * 1000,
    refresh: answer.refresh_token,
  };
}

const refused = (answer: CanvaTokens | Refusal): answer is Refusal => "status" in answer;

/**
 * Finishes a developer's sign-in: the code Canva sent their browser back with becomes the tokens,
 * kept as the one connection. Connecting again replaces it, which is how another account, or a
 * connection Canva revoked, is put right.
 */
export async function connectCanva(
  input: CanvaConnectInput,
  userId: string,
): Promise<{ connected: true }> {
  const answer = await grant({
    grant_type: "authorization_code",
    code: input.code,
    code_verifier: input.verifier,
    redirect_uri: input.redirect,
  });
  // A code is good once and briefly, so a refusal here is the caller's to retry from the start.
  if (refused(answer)) {
    if (answer.status === 401)
      throw new AiError("config", `canva refused the app: ${answer.detail}`);
    throw new AiError("input", "Canva did not accept the sign-in; start it again");
  }
  const now = new Date().toISOString();
  const { error } = await serviceDb()
    .from("canva_connection")
    .upsert({
      id: true,
      sealed: await seal(answer, app().secret),
      connected_by: userId,
      connected_at: now,
      updated_at: now,
    });
  if (error) throw new AiError("upstream", `canva_connection: ${error.message}`);
  held = answer;
  return { connected: true };
}

/** The tokens this process last read or was given, so a drawing asks the database only to refresh. */
let held: CanvaTokens | null = null;
/** The refresh under way, shared: a refresh token is good once, so two at a time would lose one. */
let refreshing: Promise<string> | null = null;

/** Whether tokens have long enough left to see a drawing through. */
const fresh = (tokens: CanvaTokens | null): boolean =>
  tokens !== null && tokens.until - MARGIN_MS > Date.now();

async function stored(
  secret: string,
): Promise<{ sealed: string; tokens: CanvaTokens | null } | null> {
  const { data, error } = await serviceDb()
    .from("canva_connection")
    .select("sealed")
    .eq("id", true)
    .maybeSingle();
  if (error) throw new AiError("upstream", `canva_connection: ${error.message}`);
  return data ? { sealed: data.sealed, tokens: await unseal(data.sealed, secret) } : null;
}

const NOT_CONNECTED = `Canva is not connected: a developer opens ${CANVA_CONNECT_PATH} on the site`;

async function refresh(): Promise<string> {
  const { secret } = app();
  const row = await stored(secret);
  if (!row?.tokens) throw new AiError("config", NOT_CONNECTED);
  // Another instance may have refreshed since this one last looked.
  if (fresh(row.tokens)) {
    held = row.tokens;
    return row.tokens.access;
  }
  const answer = await grant({ grant_type: "refresh_token", refresh_token: row.tokens.refresh });
  if (refused(answer)) {
    // A spent token: another instance used it first and has kept the next, or Canva revoked the
    // connection (the person removed the app, or the token lapsed unused).
    const again = answer.code === "invalid_grant" ? await stored(secret) : null;
    if (again?.tokens && again.sealed !== row.sealed && fresh(again.tokens)) {
      held = again.tokens;
      return again.tokens.access;
    }
    if (answer.code === "invalid_grant" || answer.status === 401)
      throw new AiError(
        "config",
        `Canva's connection has lapsed (${answer.detail}); connect again`,
      );
    throw new AiError("upstream", `canva token answered ${answer.status}: ${answer.detail}`);
  }
  held = answer;
  // Kept before it is used: the old refresh token is spent, so losing this one loses the connection.
  const { error } = await serviceDb()
    .from("canva_connection")
    .update({ sealed: await seal(answer, secret), updated_at: new Date().toISOString() })
    .eq("id", true);
  if (error)
    throw new AiError("upstream", `canva_connection: the new token was not kept: ${error.message}`);
  return answer.access;
}

/** An access token for the connected account, refreshed when it is near its end. */
export function canvaAccess(): Promise<string> {
  if (held && fresh(held)) return Promise.resolve(held.access);
  refreshing ??= refresh().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** Forgets the token this process holds, when Canva says it is no longer good. */
export function forgetCanvaAccess(): void {
  held = null;
}
