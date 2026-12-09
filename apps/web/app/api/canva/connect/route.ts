import { createHash, randomBytes } from "node:crypto";
import { CANVA_CALLBACK_PATH } from "@ws/db/contract";
import { NextResponse } from "next/server";
import { canvaAuthorizeUrl } from "../../../../lib/ai";
import { developer, KEPT, refuse } from "../sign-in";

export const dynamic = "force-dynamic";

/**
 * Starts connecting the Canva account the Graphics tool draws with: a developer opens this
 * address once, and is sent to Canva to let the tool draw as them, on their own AI allowance.
 * The verifier and the state are made here and kept in a cookie only these routes read; Canva is
 * sent the verifier's hash, so a code it hands back is of use to this browser alone.
 */
export async function GET(request: Request): Promise<Response> {
  const asked = await developer(request);
  if (asked instanceof Response) return asked;
  const verifier = randomBytes(64).toString("base64url");
  const state = randomBytes(32).toString("base64url");
  let url: string;
  try {
    url = await canvaAuthorizeUrl(
      {
        redirect: `${asked.origin}${CANVA_CALLBACK_PATH}`,
        challenge: createHash("sha256").update(verifier).digest("base64url"),
        state,
      },
      asked.token,
    );
  } catch (error) {
    return refuse(502, error instanceof Error ? error.message : "Canva did not connect.");
  }
  const leave = NextResponse.redirect(url);
  leave.cookies.set(KEPT.name, JSON.stringify({ state, verifier }), KEPT.options);
  return leave;
}
