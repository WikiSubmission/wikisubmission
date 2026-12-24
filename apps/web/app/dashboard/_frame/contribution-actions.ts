"use server";

import { isUuid } from "@ws/db";
import { site } from "@ws/site";
import { revalidatePath } from "next/cache";
import { NOT_SAVED } from "../../../content/errors";
import { authClient, requireViewer } from "../../../lib/auth/server";
import { isConcern } from "../../../lib/dashboard/contributions";
import { isAccountId } from "../../../lib/dashboard/profiles";
import { GONE, NOT_YOURS, type Refusal, refusalOf } from "../../../lib/dashboard/refusals";

/** The database's refusals, in its words, and the dashboard's. */
const REFUSALS: ReadonlyArray<Refusal> = [
  ["you may already edit this", "You may already edit this."],
  ["sign in to ask", "Sign in to ask."],
  ["not open to members", "Ask on a community's page, for that community."],
  ["too many open requests", "Three requests are open. Wait for an answer first."],
  ["too many requests today", "Too many requests today. Ask again tomorrow."],
  ["no such scope", "Choose an area or a language from the list."],
  [
    "grants are for contributors",
    "Only contributors are granted; developers and above edit everything.",
  ],
  ["only a developer or above takes", "Only a developer or above takes a grant back."],
  ["only a developer", "Only a developer or above decides requests."],
  ["only an admin", "Only an admin grants by hand."],
  ["no open request", "Already decided."],
  ["no such grant", "Already removed."],
  NOT_YOURS,
  GONE,
];

const said = (error: { message: string }) => refusalOf(error, REFUSALS) ?? NOT_SAVED;

/**
 * Everything that shows access is read again: the tools' notes, the requests, a member's grants
 * and the person's Permissions. A community's page reads its Edit on every request.
 */
const reread = () => revalidatePath(site.dashboard, "layout");

/** A note as it is sent: trimmed, and no longer than the database keeps. */
const noted = (note: unknown) => (typeof note === "string" ? note.trim().slice(0, 500) : "");

/**
 * Someone asks to edit a concern, or an area, a language or one community of it, with a note for
 * whoever decides: a contributor anything, a member one community. Answers with what went wrong,
 * or null.
 */
export async function askToEdit(
  concern: string,
  scope: string,
  note: string,
): Promise<string | null> {
  await requireViewer("member");
  if (!isConcern(concern) || typeof scope !== "string") return "No such part of the dashboard.";
  const db = await authClient();
  const { error } = await db.rpc("request_contribution", {
    p_concern: concern,
    p_scope: scope,
    p_note: noted(note),
  });
  if (error) return said(error);
  reread();
  return null;
}

/** The person who asked takes an open request back. */
export async function withdrawRequest(id: string): Promise<string | null> {
  await requireViewer("member");
  if (!isUuid(id)) return "Already decided.";
  const db = await authClient();
  const { error } = await db.rpc("withdraw_contribution_request", { p_id: id });
  if (error) return said(error);
  reread();
  return null;
}

/** Someone gives up a grant of their own. */
export async function stopEditing(concern: string, scope: string): Promise<string | null> {
  await requireViewer("member");
  if (!isConcern(concern) || typeof scope !== "string") return "No such grant.";
  const db = await authClient();
  const { error } = await db.rpc("leave_contribution", { p_concern: concern, p_scope: scope });
  if (error) return said(error);
  reread();
  return null;
}

/**
 * A developer or above approves a request, which grants it, or declines it, with a note to the
 * person who asked, who is told either way.
 */
export async function decideRequest(
  id: string,
  approve: boolean,
  note = "",
): Promise<string | null> {
  await requireViewer("developer");
  if (!isUuid(id) || typeof approve !== "boolean") return "Already decided.";
  const db = await authClient();
  const { error } = await db.rpc("decide_contribution_request", {
    p_id: id,
    p_approve: approve,
    p_note: noted(note),
  });
  if (error) return said(error);
  reread();
  return null;
}

/** An admin grants someone a concern, or a scope of it their role may hold, from their page. */
export async function grantEdit(
  profile: string,
  concern: string,
  scope: string,
  notify = false,
): Promise<string | null> {
  await requireViewer("admin");
  if (!isAccountId(profile) || !isConcern(concern)) return "No such grant.";
  const db = await authClient();
  const { error } = await db.rpc("grant_contribution", {
    p_profile: profile,
    p_concern: concern,
    p_scope: scope,
    p_notify: notify,
  });
  if (error) return said(error);
  reread();
  return null;
}

/** A developer or above takes a grant back, recording a note and optionally telling its holder. */
export async function revokeEdit(
  profile: string,
  concern: string,
  scope: string,
  note = "",
  notify = false,
): Promise<string | null> {
  await requireViewer("developer");
  if (!isAccountId(profile) || !isConcern(concern)) return "No such grant.";
  const db = await authClient();
  const { error } = await db.rpc("revoke_contribution", {
    p_profile: profile,
    p_concern: concern,
    p_scope: scope,
    p_note: noted(note),
    p_notify: notify,
  });
  if (error) return said(error);
  reread();
  return null;
}
