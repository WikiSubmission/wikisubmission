"use server";

// Studio's saves. The database checks the Studio grant again on every one, and what a ready file
// must have.

import { isUuid } from "@ws/db";
import { revalidatePath } from "next/cache";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { authClient, requireViewer } from "../../../../lib/auth/server";
import { NEWER_CHANGE } from "../../../../lib/dashboard/refusals";
import { tabById, toolById } from "../../../../lib/dashboard/tools";
import { type FileChange, gapsOf, MOST_TOGETHER } from "./filing";
import type { Asset } from "./studio";

type Why = string | null;

function refused(error: { code?: string; message: string }): string {
  if (error.code === "42501") return "Not yours to change.";
  if (error.code === "40001") return NEWER_CHANGE;
  console.error("studio:", error);
  return NOT_SAVED_SHORT;
}

function reread() {
  revalidatePath(tabById("studio").href, "layout");
}

/**
 * Changes to one file or many. Each is laid over the file as it stands now, so a change says only
 * what it touches. What was refused does not hold back the rest, and is counted in the reason.
 */
export async function saveFiles(changes: FileChange[]): Promise<Why> {
  await requireViewer(toolById("studio").minimum);
  if (
    !Array.isArray(changes) ||
    changes.length > MOST_TOGETHER ||
    !changes.every((c) => isUuid(c?.id))
  )
    return NOT_SAVED_SHORT;
  if (!changes.length) return null;
  const db = await authClient();
  const { data, error } = await db
    .from("studio_assets")
    .select("*")
    .in(
      "id",
      changes.map((c) => c.id),
    );
  if (error) return refused(error);
  const rows = new Map(data.map((a) => [a.id, a]));

  const save = async ({ id, patch }: FileChange): Promise<Why> => {
    const was = rows.get(id);
    if (!was) return "Gone since the page was drawn.";
    const a: Asset = { ...was, ...patch };
    if (!a.title.trim()) return "It needs a name.";
    if (a.state === "review" && gapsOf(a).length)
      return was.state === "review"
        ? "A ready file keeps all it needs. Take it back to draft first."
        : "It is not ready yet.";
    const { error: failed } = await db.rpc("save_studio_asset", {
      p_id: id,
      p_updated: was.updated_at,
      p_title: a.title,
      p_medium: a.medium,
      p_kind: a.kind,
      p_description: a.description,
      p_credit: a.credit,
      p_source: a.source,
      p_archival: a.archival,
      p_origin: a.origin,
      p_rights: a.rights,
      p_terms: a.terms,
      p_subjects: a.subjects,
      p_themes: a.themes,
      p_moods: a.moods,
      p_uses: a.uses,
      p_details: a.details,
      p_state: a.state,
    });
    return failed ? refused(failed) : null;
  };

  const reasons: string[] = [];
  // A few at a time, so a hundred files do not take every connection there is.
  for (let i = 0; i < changes.length; i += 8)
    for (const why of await Promise.all(changes.slice(i, i + 8).map(save)))
      if (why) reasons.push(why);
  if (reasons.length < changes.length) reread();
  if (!reasons.length) return null;
  return changes.length === 1
    ? (reasons[0] ?? NOT_SAVED_SHORT)
    : `${reasons.length} of ${changes.length} not saved. ${reasons[0]}`;
}

/** Whether all of a file arrived, for one whose upload stopped as it ended. */
export async function finishFile(id: string): Promise<Why> {
  await requireViewer(toolById("studio").minimum);
  if (!isUuid(id)) return NOT_SAVED_SHORT;
  const db = await authClient();
  const { error } = await db.rpc("finish_studio_asset", { p_id: id });
  if (error)
    return error.code === "42501"
      ? refused(error)
      : "Not all of it is here. Choose the file again.";
  reread();
  return null;
}
