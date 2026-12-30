"use server";

// The online groups on the dashboard: added, a field of one set, their contacts added, linked and
// unlinked, their order, and one removed.

import { communityId, isUuid } from "@ws/db";
import { NOT_SAVED_SHORT } from "../../../../../content/errors";
import { authClient, requireViewer } from "../../../../../lib/auth/server";
import { justMade } from "../../../../../lib/dashboard/coded";
import { toolById } from "../../../../../lib/dashboard/tools";
import { ACCESS, CONTACT_FIELDS, isPlatform, ONLINE_FIELDS, tagsFrom } from "../fields";
import { onlineContactHref, onlineHref } from "../links";
import { refresh, refused, said } from "./common";

/** A new group by name and platform, its id minted from the name as a community's is. */
export async function addOnline(
  name: unknown,
  platform: unknown,
): Promise<{ href: string } | { error: string }> {
  await requireViewer(toolById("online").minimum);
  if (typeof name !== "string" || !name.trim()) return { error: "A name." };
  if (typeof platform !== "string" || !isPlatform(platform)) return { error: "A platform." };
  const wrong = refused(ONLINE_FIELDS, "name", name.trim());
  if (wrong) return { error: wrong };
  const db = await authClient();
  // The id is minted clear of every taken one, so a failed read mints nothing.
  const { data: taken, error: unread } = await db.from("online_communities").select("id");
  if (unread) return { error: said(unread) };
  const id = communityId(
    name,
    (taken ?? []).map((o) => o.id),
  );
  const { error } = await db.rpc("save_online_community", {
    p_id: id,
    p_patch: { name: name.trim(), platform, url: "https://" },
    p_fresh: true,
  });
  if (error) return { error: said(error) };
  refresh();
  return { href: onlineHref(id) };
}

export async function setOnline(id: unknown, key: unknown, value: unknown): Promise<string | null> {
  await requireViewer(toolById("online").minimum);
  if (typeof id !== "string" || typeof key !== "string" || typeof value !== "string")
    return NOT_SAVED_SHORT;
  const wrong =
    key === "access"
      ? ACCESS.some((a) => a.value === value)
        ? null
        : "Choose one of the options."
      : refused(ONLINE_FIELDS, key, value);
  if (wrong) return wrong;
  const db = await authClient();
  const patch = key === "published" ? { published: value === "true" } : { [key]: value };
  const { error } = await db.rpc("save_online_community", { p_id: id, p_patch: patch });
  if (error) return said(error);
  refresh();
  return null;
}

/** A group's tags, the whole list in its order, as a gathering's are kept. */
export async function setOnlineTags(id: unknown, tags: unknown): Promise<string | null> {
  await requireViewer(toolById("online").minimum);
  if (typeof id !== "string") return NOT_SAVED_SHORT;
  const kept = tagsFrom(tags);
  if ("error" in kept) return kept.error;
  const db = await authClient();
  const { error } = await db.rpc("save_online_community", {
    p_id: id,
    p_patch: { tags: kept.tags },
  });
  if (error) return said(error);
  refresh();
  return null;
}

/** A new contact by name, linked to a group by invite, answering with their page's address. */
export async function addOnlineContact(
  online: unknown,
  name: unknown,
): Promise<{ href: string } | { error: string }> {
  await requireViewer(toolById("online").minimum);
  if (typeof online !== "string") return { error: "No such group." };
  if (typeof name !== "string" || !name.trim()) return { error: "A name." };
  const wrong = refused(CONTACT_FIELDS, "name", name.trim());
  if (wrong) return { error: wrong };
  const db = await authClient();
  const { data, error } = await db.rpc("save_online_contact", {
    p_online: online,
    p_patch: { name: name.trim() },
  });
  if (error) return { error: said(error) };
  refresh();
  return { href: onlineContactHref(online, justMade(data)) };
}

export async function linkOnlineContact(online: unknown, value: unknown): Promise<string | null> {
  await requireViewer(toolById("online").minimum);
  const contact = value;
  if (typeof online !== "string" || !isUuid(contact)) return "Choose a contact.";
  const db = await authClient();
  const { error } = await db.rpc("link_online_contact", { p_online: online, p_contact: contact });
  if (error) return said(error);
  refresh();
  return null;
}

export async function unlinkOnlineContact(
  online: unknown,
  contact: unknown,
): Promise<string | null> {
  await requireViewer(toolById("online").minimum);
  if (typeof online !== "string" || !isUuid(contact)) return "No such contact.";
  const db = await authClient();
  const { error } = await db.rpc("unlink_online_contact", { p_online: online, p_contact: contact });
  if (error) return said(error);
  refresh();
  return null;
}

/** The groups in a new order, every id in its place. */
export async function reorderOnline(ids: unknown): Promise<string | null> {
  await requireViewer(toolById("online").minimum);
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string")) return NOT_SAVED_SHORT;
  const db = await authClient();
  const { error } = await db.rpc("reorder_online_communities", { p_ids: ids });
  if (error) return said(error);
  refresh();
  return null;
}

export async function removeOnline(id: unknown): Promise<string | null> {
  // Removing altogether is a developer's alone, as the database also holds.
  await requireViewer("developer");
  if (typeof id !== "string") return "No such online community.";
  const db = await authClient();
  const { error } = await db.rpc("remove_online_community", { p_id: id });
  if (error) return said(error);
  refresh();
  return null;
}
