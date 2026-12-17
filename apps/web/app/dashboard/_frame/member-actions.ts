"use server";

import { atLeast, isRole } from "@ws/db";
import { site } from "@ws/site";
import { revalidatePath, revalidateTag } from "next/cache";
import { NOT_SAVED_SHORT } from "../../../content/errors";
import { authClient, requireViewer } from "../../../lib/auth/server";
import { isAccountId } from "../../../lib/dashboard/profiles";
import { NOT_YOURS, type Refusal, refusalOf } from "../../../lib/dashboard/refusals";
import { SIGNATURES_TAG } from "../../../lib/signatures";
import { mayEdit, memberField } from "./member-fields";

/** The database's refusals, in its words, and the dashboard's. */
const REFUSALS: ReadonlyArray<Refusal> = [
  ["last admin cannot be demoted", "One admin must remain."],
  ["cannot change their own role", "Ask another admin."],
  ["a role above your own", "That role is above your own."],
  ["a person above your own role", "They rank above you."],
  NOT_YOURS,
  ["no such account", "No such account."],
  ["profiles_community_submitter", "A community is for a Submitter. Give your religion first."],
];

/**
 * Changes one field of a person from a sheet, through `set_member`, which allows the same keys
 * the registry edits and holds the same rights: a person their own name, title and bio, an admin
 * those of anyone not ranked above them, and their role within rank. The registry says first
 * whether the viewer may, against the person's role as read here; the
 * database says last. Answers with what went wrong, in the dashboard's words, or null once the
 * row was written; a refusal is returned rather than thrown, since a production build hides a
 * thrown action's message. The name and title show across the dashboard, so all of it is read
 * again.
 */
export async function setMember(id: unknown, key: unknown, value: unknown): Promise<string | null> {
  const viewer = await requireViewer("member");
  if (typeof id !== "string" || !isAccountId(id)) return "No such account.";
  const field = typeof key === "string" ? memberField(key) : undefined;
  if (!field?.edit) return "No such field.";
  if (typeof value !== "string") return NOT_SAVED_SHORT;
  const db = await authClient();
  const { data: member, error: unread } = await db
    .from("profiles")
    .select("id, role")
    .eq("id", id)
    .maybeSingle();
  if (unread) {
    console.error("set member:", unread);
    return NOT_SAVED_SHORT;
  }
  if (!member) return "No such account.";
  if (!mayEdit(field, viewer, member)) {
    return viewer.id !== id && !atLeast(viewer.role, member.role)
      ? "They rank above you."
      : NOT_YOURS[1];
  }
  const refused = field.edit.check(value);
  if (refused) return refused;
  if (field.key === "role" && isRole(value) && !atLeast(viewer.role, value))
    return "That role is above your own.";
  const { error } = await db.rpc("set_member", { p_target: id, p_patch: { [field.key]: value } });
  if (error) {
    const known = refusalOf(error, REFUSALS);
    if (known) return known;
    console.error("set member:", error);
    return NOT_SAVED_SHORT;
  }
  // A person's community is read by the dashboard alone; no public page shows who chose one. The
  // signed documents do name the directors, so a role or a name changed shows beneath them at once.
  if (field.key === "role" || field.key === "display_name")
    revalidateTag(SIGNATURES_TAG, { expire: 0 });
  revalidatePath(site.dashboard, "layout");
  return null;
}
