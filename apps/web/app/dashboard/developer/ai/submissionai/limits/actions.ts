"use server";

import { revalidatePath } from "next/cache";
import { authClient, requireViewer } from "../../../../../../lib/auth/server";
import { profileName, searchPattern } from "../../../../../../lib/dashboard/profiles";
import { toolById } from "../../../../../../lib/dashboard/tools";
import { limitValue, type ResetAccountPage, resetTargets } from "./fields";

function refresh() {
  // The tool's layout draws the views, so its whole subtree is read again.
  revalidatePath(toolById("submissionai").href, "layout");
  revalidatePath(toolById("profile-overview").href);
}

/** The least role that saves a limit: the tool's `changes`, which the page's controls read too. */
const savesLimits = () => {
  const tool = toolById("submissionai");
  return tool.changes ?? tool.minimum;
};

export async function saveAiLimit(key: unknown, raw: unknown): Promise<string | null> {
  await requireViewer(savesLimits());
  const parsed = limitValue(key, raw);
  if (typeof parsed === "string") return parsed;
  const db = await authClient();
  const { error } = await db.rpc("save_ai_limits", { p_patch: { [parsed.key]: parsed.value } });
  if (error) {
    console.error("ai limits:", error);
    return error.code === "23514"
      ? "Deeper answers cannot exceed the member message allowance. Adjust the deeper allowance first when lowering messages."
      : "The limit was not saved.";
  }
  refresh();
  return null;
}

/** One page of accounts for the reset sheet, available only to developers. */
export async function findResetAccounts(query: string, offset = 0): Promise<ResetAccountPage> {
  await requireViewer(toolById("submissionai").minimum);
  if (
    typeof query !== "string" ||
    query.length > 320 ||
    !Number.isSafeInteger(offset) ||
    offset < 0
  )
    throw new Error("Invalid account search.");
  const db = await authClient();
  let read = db.from("profiles").select("id,email,display_name").not("email", "is", null);
  const pattern = searchPattern(query);
  if (pattern) read = read.or(`email.ilike.${pattern},display_name.ilike.${pattern}`);
  const { data, error } = await read
    .order("email")
    .order("id")
    .range(offset, offset + 50);
  if (error) throw new Error("Accounts could not be loaded.");
  return {
    accounts: data
      .slice(0, 50)
      .flatMap((p) => (p.email ? [{ id: p.id, email: p.email, name: profileName(p) }] : [])),
    more: data.length > 50,
  };
}

/** Null means everyone. Selected account IDs are checked before any reset runs. */
export async function resetAiAllowances(
  targets: string[] | null,
): Promise<{ error: string | null; reset: string[] }> {
  await requireViewer(toolById("submissionai").minimum);
  const db = await authClient();
  const parsed = resetTargets(targets);
  if (typeof parsed === "string") return { error: parsed, reset: [] };
  const { ids } = parsed;
  if (ids !== null) {
    const { data, error } = await db.from("profiles").select("id").in("id", ids);
    if (error || data?.length !== ids.length)
      return { error: "Some accounts could not be found. Choose them again.", reset: [] };
  }
  const reset: string[] = [];
  for (const id of ids ?? [null]) {
    const { error } = await db.rpc("reset_ai_allowances", id ? { p_user: id } : {});
    if (error) {
      console.error("ai allowance reset:", error.code, error.message);
      refresh();
      return {
        error: reset.length
          ? `${reset.length} reset. The remaining accounts could not be reset. Try again.`
          : "The allowance was not reset.",
        reset,
      };
    }
    if (id) reset.push(id);
  }
  refresh();
  return { error: null, reset };
}
