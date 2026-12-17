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
 * rather than thrown, since a production build hides a thrown action's message. `stamp` is
 * the row's updated_at as the editor read it: a row saved since is left as it is and the save
 * refused, so two admins do not overwrite each other on the live system prompt. A prompt the
 * editor read with no row has no stamp, and its first save adds the row unless someone has since.
 */
export async function saveAiPrompt(
  id: unknown,
  body: unknown,
  stamp: unknown,
): Promise<string | null> {
  await requireViewer(savesPrompts());
  const prompt = AI_PROMPTS.find((p) => p.id === id);
  if (!prompt || typeof body !== "string") return "No such prompt.";
  if (stamp !== null && (typeof stamp !== "string" || Number.isNaN(Date.parse(stamp))))
    return "No such prompt.";
  const text = body.trim();
  if (text.length > MAX_AI_PROMPT)
    return `A prompt is ${MAX_AI_PROMPT.toLocaleString("en-US")} characters at most. This one is ${text.length.toLocaleString("en-US")}.`;
  const db = await authClient();
  if (stamp === null) {
    const added = await db.rpc("add_ai_prompt", {
      p_id: prompt.id,
      p_title: prompt.title,
      p_body: text,
    });
    if (added.error) {
      console.error("ai prompt:", added.error);
      return NOT_SAVED_SHORT;
    }
    if (!added.data) return NEWER_CHANGE;
    refresh();
    return null;
  }
  const { data, error } = await db
    .from("ai_prompts")
    .update({ body: text })
    .eq("id", prompt.id)
    .eq("updated_at", stamp)
    .select("id");
  if (error) {
    console.error("ai prompt:", error);
    return NOT_SAVED_SHORT;
  }
  if (!data.length) return NEWER_CHANGE;
  refresh();
  return null;
}
