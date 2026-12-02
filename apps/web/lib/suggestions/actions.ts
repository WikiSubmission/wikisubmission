"use server";

import { site } from "@ws/site";
import { revalidatePath } from "next/cache";
import { SUGGESTION } from "../../content/suggestions";
import { authClient, requireViewer } from "../auth/server";
import { type Refusal, refusalOf } from "../dashboard/refusals";

const REFUSALS: ReadonlyArray<Refusal> = [
  ["sign in to suggest", "Sign in to suggest a change."],
  ["say what to change", "Say what to change."],
  ["too many open suggestions", "Five suggestions are open. Wait for an answer first."],
  ["no such thing to change", "This is not shown any more."],
  ["only a developer", "Only a developer or above decides suggestions."],
  ["no open suggestion", "Already decided."],
];

/** Anyone signed in suggests a change to a thing the site shows. Answers what went wrong, or null. */
export async function submitSuggestion(
  kind: string,
  subject: string,
  body: string,
): Promise<string | null> {
  await requireViewer("member");
  if (typeof kind !== "string" || typeof subject !== "string" || typeof body !== "string")
    return SUGGESTION.failed;
  const db = await authClient();
  const { error } = await db.rpc("submit_suggestion", {
    p_kind: kind,
    p_subject: subject,
    p_body: body.trim().slice(0, 2000),
  });
  if (error) return refusalOf(error, REFUSALS) ?? SUGGESTION.failed;
  revalidatePath(site.dashboard, "layout");
  return null;
}

/** A developer or above marks a suggestion made or dismissed, with a note to its sender. */
export async function decideSuggestion(
  id: string,
  made: boolean,
  note = "",
): Promise<string | null> {
  await requireViewer("developer");
  const db = await authClient();
  const { error } = await db.rpc("decide_suggestion", {
    p_id: id,
    p_made: made,
    p_note: typeof note === "string" ? note.trim().slice(0, 500) : "",
  });
  if (error) return refusalOf(error, REFUSALS) ?? SUGGESTION.failed;
  revalidatePath(site.dashboard, "layout");
  return null;
}
