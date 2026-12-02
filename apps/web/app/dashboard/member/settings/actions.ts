"use server";

import { site } from "@ws/site";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { deleteAccount as deleteTheAccount } from "../../../../lib/auth/delete-account";
import { authClient, requireViewer } from "../../../../lib/auth/server";
import { NAME_MAX } from "../../../../lib/dashboard/profiles";
import { toolById } from "../../../../lib/dashboard/tools";
import { DEVICE_COOKIE } from "../../../../lib/notifications/device";
import { preferenceByKey } from "../../../../lib/preferences";

/**
 * Sets the signed-in person's name, through `set_member` on their own account. The name shows in the
 * sidebar and the navbar on every page, so the whole dashboard is read again. Answers as
 * `setPreference` does.
 */
export async function setDisplayName(name: string): Promise<string | null> {
  const viewer = await requireViewer("member");
  const trimmed = name.trim();
  if (trimmed.length > NAME_MAX) return `At most ${NAME_MAX} characters.`;
  const db = await authClient();
  const { error } = await db.rpc("set_member", {
    p_target: viewer.id,
    p_patch: { display_name: trimmed },
  });
  if (error) return NOT_SAVED_SHORT;
  revalidatePath(site.dashboard, "layout");
  return null;
}

/**
 * Sets one of the signed-in person's settings, through the database's own function, which
 * writes for the account the session holds and no other. Answers with what went wrong, in the
 * dashboard's words, or null once the row was written; a refusal is returned rather than thrown,
 * since a production build hides a thrown action's message.
 */
export async function setPreference(key: string, value: boolean): Promise<string | null> {
  await requireViewer("member");
  const preference = preferenceByKey(key);
  if (!preference) return "No such setting.";
  if (preference.locked) return "This one stays on.";
  const db = await authClient();
  const { error } = await db.rpc("set_preference", { p_key: key, p_value: value });
  if (error) return NOT_SAVED_SHORT;
  revalidatePath(toolById("settings").href);
  return null;
}

/** Takes your religion back, and with it your community, which is a Submitter's. */
export async function removeReligion(): Promise<string | null> {
  await requireViewer("member");
  const db = await authClient();
  const { error } = await db.rpc("remove_religion");
  if (error) {
    console.error("religion:", error);
    return "Not removed.";
  }
  revalidatePath(site.dashboard, "layout");
  return null;
}

/**
 * Deletes the signed-in person's account and everything kept for it, then ends this browser's
 * session. The browser leaves for the front page itself once this answers null, so every part of
 * the page that knew the account is read again. Answers as `setPreference` does.
 */
export async function deleteAccount(): Promise<string | null> {
  const viewer = await requireViewer("member");
  const db = await authClient();
  // A browser sends no Apple code, so an Apple link outlives a deletion here; the person removes
  // it in their Apple ID's settings (docs/Features/accounts.md).
  const { refused } = await deleteTheAccount(db, viewer.id);
  if (refused) return refused;
  // The account is gone, so Auth refuses the sign-out; the client clears the cookies regardless.
  await db.auth.signOut({ scope: "local" });
  (await cookies()).delete(DEVICE_COOKIE);
  return null;
}
