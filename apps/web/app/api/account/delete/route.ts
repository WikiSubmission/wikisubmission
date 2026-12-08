import { NOT_DELETED } from "../../../../content/errors";
import { deleteAccount } from "../../../../lib/auth/delete-account";
import { authDown, bearerClient } from "../../../../lib/auth/server";
import { readJson } from "../../../../lib/json-body";

export const dynamic = "force-dynamic";

/** An Apple authorization code is a few hundred bytes; the body holds nothing else. */
const MAX_BODY_BYTES = 4096;

/**
 * Deletes the account the app is signed in as, from its Settings: the access token in the
 * Authorization header, and `{ "appleCode": "..." }` when the account signs in with Apple, a code
 * the app has just asked Apple for, which revokes the app's Apple link once the account is gone.
 * Answers 200 with `{ "apple": "revoked" | "none" | "refused" | "failed" | "unconfigured" }`,
 * how the Apple link ended (`none` without a code), since a link that outlives the account is the
 * person's to remove in their Apple ID's settings; 401 when the token is missing or Auth does not
 * accept it, so the app signs in again; 400 with `{ "error" }` in the settings' words, for a
 * refusal or a body that is not such an object, which deletes nothing; 413 or 408
 * for a body over its bound or too slow.
 */
export async function POST(request: Request): Promise<Response> {
  const db = bearerClient(request);
  const signIn = Response.json({ error: "Sign in to delete your account." }, { status: 401 });
  if (!db) return signIn;
  const token = request.headers.get("authorization")?.replace(/^Bearer /i, "");
  const { data, error } = await db.auth.getUser(token);
  if (authDown(error)) return Response.json({ error: NOT_DELETED }, { status: 503 });
  if (!data.user) return signIn;
  const read = await readJson(request, MAX_BODY_BYTES);
  if ("error" in read) return Response.json({ error: read.error }, { status: read.status });
  // Every build of the app sends an object, `{}` without a code; anything else is refused before
  // the account is touched, so a garbled body never reads as a request without one.
  const body = read.value;
  if (typeof body !== "object" || body === null || Array.isArray(body))
    return Response.json({ error: NOT_DELETED }, { status: 400 });
  const code = (body as { appleCode?: unknown }).appleCode;
  if (code !== undefined && typeof code !== "string")
    return Response.json({ error: NOT_DELETED }, { status: 400 });
  const appleCode = code ?? null;
  const deletion = await deleteAccount(db, data.user.id, appleCode);
  if (deletion.refused !== null) return Response.json({ error: deletion.refused }, { status: 400 });
  return Response.json({ apple: deletion.apple }, { headers: { "cache-control": "no-store" } });
}
