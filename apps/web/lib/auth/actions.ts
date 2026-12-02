"use server";

import { isReligion } from "@ws/db";
import { site } from "@ws/site";
import { revalidatePath } from "next/cache";
import { NOT_SAVED_SHORT } from "../../content/errors";
import { authClient, requireViewer } from "./server";

/**
 * Sets the signed-in person's religion, theirs alone to give. Leaving Submitter leaves their
 * community. Answers as `setPreference` does.
 */
export async function setReligion(religion: string): Promise<string | null> {
  await requireViewer("member");
  if (!isReligion(religion)) return "Choose one.";
  const db = await authClient();
  const { error } = await db.rpc("set_religion", { p_religion: religion });
  if (error) {
    console.error("religion:", error);
    return NOT_SAVED_SHORT;
  }
  revalidatePath(site.dashboard, "layout");
  return null;
}
