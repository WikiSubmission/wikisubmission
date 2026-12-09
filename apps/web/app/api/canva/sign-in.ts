import "server-only";

import { atLeast } from "@ws/db";
import { CANVA_CONNECT_PATH } from "@ws/db/contract";
import { site } from "@ws/site";
import { NextResponse } from "next/server";
import { publicOrigin } from "../../../lib/auth/origin";
import { authClient, COOKIES, getViewer } from "../../../lib/auth/server";

/**
 * What the browser keeps between leaving for Canva and coming back: the state Canva must return
 * and the verifier that proves the same browser finished what it started. Read by these two
 * routes alone, never by a script, and gone in ten minutes.
 */
export const KEPT = {
  name: "ws-canva",
  options: { ...COOKIES, httpOnly: true, path: "/api/canva", maxAge: 600 },
} as const;

/** A refusal in words, for a route a developer opens by hand: there is no page to show it on. */
export const refuse = (status: number, sentence: string) =>
  new Response(`${sentence}\n`, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });

/**
 * The signed-in developer's session token, which the `ai` service checks again as them, and the
 * origin they are on. A stranger is sent to sign in and back to the start; anyone below a
 * developer is told nothing is here, as the dashboard does.
 */
export async function developer(
  request: Request,
): Promise<{ token: string; origin: string } | Response> {
  const origin = publicOrigin(request);
  const viewer = await getViewer();
  const db = await authClient();
  const token = viewer ? (await db.auth.getSession()).data.session?.access_token : undefined;
  if (!viewer || !token) {
    const to = new URL(site.signIn, origin);
    to.searchParams.set("next", CANVA_CONNECT_PATH);
    return NextResponse.redirect(to);
  }
  if (!atLeast(viewer.role, "developer")) return refuse(404, "Not found.");
  return { token, origin };
}
