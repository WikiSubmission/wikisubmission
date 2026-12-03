"use server";

import { AI_PROMPTS, MAX_AI_PROMPT } from "@ws/db/contract";
import { revalidatePath } from "next/cache";
import { NOT_SAVED_SHORT } from "../../../../../content/errors";
import { authClient, requireViewer } from "../../../../../lib/auth/server";
import { NEWER_CHANGE } from "../../../../../lib/dashboard/refusals";
import { toolById } from "../../../../../lib/dashboard/tools";

/** The tool's page shows the prompts, so it shows the change. The service reads them within a minute. */
const refresh = () => revalidatePath(toolById("submissionai").href);

/** The least role that saves a prompt: the tool's `changes`, which the page's editor reads too. */
const savesPrompts = () => {
  const tool = toolById("submissionai");
  return tool.changes ?? tool.minimum;
};

/**
 * An admin rewrites one of the assistant's prompts; a developer reads them. Every edit is logged in content_changes,
 * so none is lost. Answers with what went wrong, or null once it saved: a refusal is returned
 * rather than thrown, since a production build hides a thrown action's message. A prompt with no
 * row yet cannot be saved from here; its row is content, added with pnpm db prod:run. `stamp` is
 * the row's updated_at as the editor read it: a row saved since is left as it is and the save
 * refused, so two admins do not overwrite each other on the live system prompt.
 */
export async function saveAiPrompt(
  id: unknown,
  body: unknown,
  stamp: unknown,
): Promise<string | null> {
  await requireViewer(savesPrompts());
  if (typeof id !== "string" || !AI_PROMPTS.some((p) => p.id === id)) return "No such prompt.";
  if (typeof body !== "string" || typeof stamp !== "string" || Number.isNaN(Date.parse(stamp)))
    return "No such prompt.";
  const text = body.trim();
  if (text.length > MAX_AI_PROMPT)
    return `A prompt is ${MAX_AI_PROMPT.toLocaleString("en-US")} characters at most. This one is ${text.length.toLocaleString("en-US")}.`;
  const db = await authClient();
  const { data, error } = await db
    .from("ai_prompts")
    .update({ body: text })
    .eq("id", id)
    .eq("updated_at", stamp)
    .select("id");
  if (error) {
    console.error("ai prompt:", error);
    return NOT_SAVED_SHORT;
  }
  if (!data.length) {
    const { data: row } = await db.from("ai_prompts").select("id").eq("id", id).maybeSingle();
    return row ? NEWER_CHANGE : "This prompt has no row yet. Add it with pnpm db prod:run.";
  }
  refresh();
  return null;
}
