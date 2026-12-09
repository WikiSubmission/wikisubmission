import { timingSafeEqual } from "node:crypto";
import { CANVA_CALLBACK_PATH, CANVA_CONNECT_PATH } from "@ws/db/contract";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { connectCanva } from "../../../../lib/ai";
import { tabById } from "../../../../lib/dashboard/tools";
import { developer, KEPT, refuse } from "../sign-in";

export const dynamic = "force-dynamic";

const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** The state and verifier the connect route kept, or null when the cookie is gone or not ours. */
async function kept(): Promise<{ state: string; verifier: string } | null> {
  try {
    const read = JSON.parse((await cookies()).get(KEPT.name)?.value ?? "") as {
      state?: unknown;
      verifier?: unknown;
    };
    return typeof read.state === "string" && typeof read.verifier === "string"
      ? { state: read.state, verifier: read.verifier }
      : null;
  } catch {
    return null;
  }
}

/**
 * Where Canva sends the developer back: the redirect URL the Canva app lists. The state must be
 * the one this browser was sent with, or the flow stops; then the `ai` service trades the code and
 * the verifier for the account's tokens and keeps them, and the developer lands on the Graphics
 * tool. The tokens never pass through the browser or this app.
 */
export async function GET(request: Request): Promise<Response> {
  const asked = await developer(request);
  if (asked instanceof Response) return asked;
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const started = await kept();
  if (!code || !state || !started || !same(state, started.state))
    return refuse(
      400,
      `Canva's answer does not match a sign-in this browser started. Start again at ${CANVA_CONNECT_PATH}.`,
    );
  try {
    await connectCanva(
      { redirect: `${asked.origin}${CANVA_CALLBACK_PATH}`, code, verifier: started.verifier },
      asked.token,
    );
  } catch (error) {
    return refuse(502, error instanceof Error ? error.message : "Canva did not connect.");
  }
  const back = NextResponse.redirect(new URL(tabById("artwork").href, asked.origin));
  back.cookies.set(KEPT.name, "", { ...KEPT.options, maxAge: 0 });
  return back;
}
