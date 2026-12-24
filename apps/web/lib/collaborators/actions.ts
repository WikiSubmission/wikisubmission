"use server";

// Who collaborates on a thing, changed by whoever keeps it, which the database asks on every call.

import { site } from "@ws/site";
import { revalidatePath } from "next/cache";
import { NOT_SAVED_SHORT } from "../../content/errors";
import { authClient, requireViewer } from "../auth/server";
import { tabById } from "../dashboard/tools";
import { type CollaborationKind, emailsOf } from "./index";

type Why = string | null;

/** The pages that show a kind's collaborators, read again after a change. */
const PAGES: Record<CollaborationKind, readonly string[]> = {
  studio_album: [tabById("studio").href, site.studio],
};

function answered(kind: CollaborationKind, error: { code?: string } | null): Why {
  if (!error) {
    for (const path of PAGES[kind]) revalidatePath(path, "layout");
    return null;
  }
  if (error.code === "42501") return "Not yours to change.";
  if (error.code === "23514") return "At most 40 collaborators.";
  console.error("collaborators:", error);
  return NOT_SAVED_SHORT;
}

export async function addCollaborators(
  kind: CollaborationKind,
  id: string,
  typed: string,
): Promise<Why> {
  await requireViewer("contributor");
  if (!Object.hasOwn(PAGES, kind) || typeof typed !== "string") return NOT_SAVED_SHORT;
  const emails = emailsOf(typed);
  if (!emails) return "Give each as an email address.";
  if (!emails.length) return null;
  const db = await authClient();
  const { error } = await db.rpc("add_collaborators", {
    p_kind: kind,
    p_subject: id,
    p_emails: emails,
  });
  return answered(kind, error);
}

/** Puts back one who was picked as an account, after a removal is undone. */
export async function restoreCollaborator(
  kind: CollaborationKind,
  id: string,
  member: string,
): Promise<Why> {
  await requireViewer("contributor");
  if (!Object.hasOwn(PAGES, kind)) return NOT_SAVED_SHORT;
  const db = await authClient();
  const { error } = await db.rpc("add_collaborators", {
    p_kind: kind,
    p_subject: id,
    p_emails: [],
    p_members: [member],
  });
  return answered(kind, error);
}

export async function removeCollaborator(
  kind: CollaborationKind,
  id: string,
  collaborator: string,
): Promise<Why> {
  await requireViewer("contributor");
  if (!Object.hasOwn(PAGES, kind)) return NOT_SAVED_SHORT;
  const db = await authClient();
  const { error } = await db.rpc("remove_collaborator", {
    p_kind: kind,
    p_subject: id,
    p_id: collaborator,
  });
  return answered(kind, error);
}
