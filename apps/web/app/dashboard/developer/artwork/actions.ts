"use server";

import { isUuid } from "@ws/db";
import { revalidatePath } from "next/cache";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { authClient, requireViewer } from "../../../../lib/auth/server";
import { GRAPHICS } from "../../../../lib/dashboard/artwork";
import { NEWER_CHANGE } from "../../../../lib/dashboard/refusals";
import { toolById } from "../../../../lib/dashboard/tools";
import { type GraphicRun, graphicRuns } from "./reads";

/** The tool's page shows the prompts, so it shows the change. Pictures are not saved here: the ai service stores and removes them. */
const refresh = () => revalidatePath(toolById(GRAPHICS.tool).href);

/** The longest prompt kept; the image model reads about this much. */
const MAX_PROMPT = 4000;

/**
 * A developer rewrites one prompt. Every edit is logged in content_changes, so none is lost.
 * Answers with what went wrong, or null once it saved: a refusal is returned rather than thrown,
 * since a production build hides a thrown action's message. `stamp` is the row's updated_at as the
 * editor read it: a row saved since is left as it is and the save refused, so two developers do not
 * overwrite each other on the house prompt every picture is drawn from.
 */
export async function savePrompt(
  id: unknown,
  body: unknown,
  stamp: unknown,
): Promise<string | null> {
  await requireViewer(toolById(GRAPHICS.tool).minimum);
  if (typeof id !== "string" || typeof body !== "string") return "No such prompt.";
  if (typeof stamp !== "string" || Number.isNaN(Date.parse(stamp))) return "No such prompt.";
  const text = body.trim();
  if (text.length > MAX_PROMPT)
    return `A prompt is ${MAX_PROMPT.toLocaleString("en-US")} characters at most. This one is ${text.length.toLocaleString("en-US")}.`;
  const db = await authClient();
  const { data, error } = await db
    .from("graphics_prompts")
    .update({ body: text })
    .eq("id", id)
    .eq("updated_at", stamp)
    .select("id");
  if (error) {
    console.error("prompt:", error);
    return NOT_SAVED_SHORT;
  }
  if (!data.length) {
    const { data: row } = await db.from("graphics_prompts").select("id").eq("id", id).maybeSingle();
    return row ? NEWER_CHANGE : "No such prompt.";
  }
  refresh();
  return null;
}

/** The history's next page, the runs older than `before`. */
export async function olderGraphics(
  before: unknown,
): Promise<{ runs: GraphicRun[]; more: boolean }> {
  await requireViewer(toolById(GRAPHICS.tool).minimum);
  if (!isUuid(before)) return { runs: [], more: false };
  return graphicRuns(before);
}
