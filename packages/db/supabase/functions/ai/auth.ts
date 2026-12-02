import { connect, type Db, retrying, within } from "../_shared/db.ts";
import { env } from "../_shared/env.ts";
import { sameSecret } from "../_shared/secret.ts";
import { admitSession } from "./admission.ts";
import { AiError } from "./errors.ts";
import type { Caller, Role } from "./tasks.ts";

/**
 * Whether the service has what it cannot answer without. The health check fails while one is
 * missing, so a deploy whose variable reference broke never takes the traffic from the one before.
 * Each read is spelled out, so scripts/check-functions-env.mjs sees it.
 */
export const ready = () =>
  [
    env("SUPABASE_URL", "optional"),
    env("SUPABASE_ANON_KEY", "optional"),
    env("SUPABASE_SERVICE_ROLE_KEY", "optional"),
    env("ANTHROPIC_API_KEY", "optional"),
    env("OPENAI_API_KEY", "optional"),
    env("AI_GUEST_SECRET", "optional"),
  ].every(Boolean);

/** The project's address and anon key, without which no caller can be told from another. */
function project(): { url: string; anon: string } {
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !anon) {
    throw new AiError("config", "SUPABASE_URL and SUPABASE_ANON_KEY are required");
  }
  return { url, anon };
}

/** Auth is given this long to vouch for a session, retries included, so it cannot hold a request. */
const AUTH_MS = 5_000;

let anonClient: { key: string; db: Db } | null = null;

/** The anon client, made once: a session is vouched for through it, and a role asked as the caller. */
function anonDb(url: string, anon: string): Db {
  const key = `${url}|${anon}`;
  if (anonClient?.key !== key) {
    anonClient = { key, db: connect(url, anon, within(retrying(), AUTH_MS)) };
  }
  return anonClient.db;
}

/**
 * Who is calling: the site itself, with the anon key, or a signed-in reader, whose session token
 * Supabase Auth vouches for. Anything else is refused. Only a session costs a call to Auth, so a
 * caller sending sessions is held by address before any of them reaches it.
 */
export async function authenticate(req: Request, address: string): Promise<Caller> {
  const { url, anon } = project();
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
  if (!token) throw new AiError("auth", "a bearer token is required");
  if (sameSecret(token, anon)) return { anonymous: true };
  admitSession(address);
  const { data, error } = await anonDb(url, anon).auth.getUser(token);
  if (error || !data.user) {
    throw new AiError("auth", `not a session: ${error?.message ?? "no user"}`);
  }
  return { anonymous: false, userId: data.user.id, token };
}

/** Throws unless the caller is signed in with at least `minimum`, as the database says, asked as them. */
export async function requireRole(caller: Caller, minimum: Role) {
  if (caller.anonymous) throw new AiError("auth", `sign in as a ${minimum}`);
  const { url, anon } = project();
  const { data, error } = await anonDb(url, anon)
    .rpc("has_role", { minimum }, { get: true })
    .setHeader("authorization", `Bearer ${caller.token}`);
  if (error) throw new AiError("upstream", `has_role: ${error.message}`);
  if (data !== true) throw new AiError("auth", `for a ${minimum} or above`);
}

/** Regular signed-in readers have the same Library access as guests. */
export async function mayReadStaff(caller: Caller): Promise<boolean> {
  if (caller.anonymous) return false;
  const { url, anon } = project();
  const { data, error } = await anonDb(url, anon)
    .rpc("has_role", { minimum: "contributor" }, { get: true })
    .setHeader("authorization", `Bearer ${caller.token}`);
  if (error) throw new AiError("upstream", `has_role: ${error.message}`);
  return data === true;
}
