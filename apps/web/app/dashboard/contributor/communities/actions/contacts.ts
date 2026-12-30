"use server";

// A community's contacts on the dashboard: added, a field of one set, linked and unlinked, their
// order, and one removed.

import { COMMUNITY_ID, isUuid } from "@ws/db";
import { NOT_SAVED_SHORT } from "../../../../../content/errors";
import { authClient, requireViewer } from "../../../../../lib/auth/server";
import { justMade } from "../../../../../lib/dashboard/coded";
import { requireTool } from "../../../_frame/access";
import { CONTACT_FIELDS, instagramHandle, phoneAsKept } from "../fields";
import { contactHref } from "../links";
import { refresh, refused, said } from "./common";

/** A new contact by name, linked to the community, answering with their page's address. */
export async function addContact(
  community: unknown,
  name: unknown,
): Promise<{ href: string } | { error: string }> {
  await requireTool("physical");
  if (typeof community !== "string") return { error: "No such community." };
  if (typeof name !== "string" || !name.trim()) return { error: "A name." };
  const wrong = refused(CONTACT_FIELDS, "name", name.trim());
  if (wrong) return { error: wrong };
  const db = await authClient();
  const { data, error } = await db.rpc("save_contact", {
    p_community: community,
    p_patch: { name: name.trim() },
  });
  if (error) return { error: said(error) };
  refresh();
  return { href: contactHref(community, justMade(data)) };
}

export async function setContact(
  id: unknown,
  key: unknown,
  value: unknown,
): Promise<string | null> {
  await requireTool("physical");
  if (!isUuid(id) || typeof key !== "string" || typeof value !== "string") return NOT_SAVED_SHORT;
  const kept =
    key === "instagram" ? instagramHandle(value) : key === "phone" ? phoneAsKept(value) : value;
  const wrong = refused(CONTACT_FIELDS, key, kept);
  if (wrong) return wrong;
  const db = await authClient();
  const { error } = await db.rpc("save_contact", {
    p_id: id,
    p_community: "",
    p_patch: { [key]: kept },
  });
  if (error) return said(error);
  refresh();
  return null;
}

/** An existing contact linked to a community; `value` is the contact's key. */
export async function linkContact(community: unknown, value: unknown): Promise<string | null> {
  await requireTool("physical");
  const contact = value;
  if (typeof community !== "string" || !isUuid(contact)) return "Choose a contact.";
  const db = await authClient();
  const { error } = await db.rpc("link_contact", { p_community: community, p_contact: contact });
  if (error) return said(error);
  refresh();
  return null;
}

/** A community's contacts in the order given, as the public page and the app then list them. */
export async function reorderContacts(community: unknown, ids: unknown): Promise<string | null> {
  await requireTool("physical");
  if (
    typeof community !== "string" ||
    !COMMUNITY_ID.test(community) ||
    !Array.isArray(ids) ||
    !ids.every(isUuid)
  )
    return "No such contacts.";
  const db = await authClient();
  const { error } = await db.rpc("reorder_community_contacts", {
    p_community: community,
    p_contacts: ids,
  });
  if (error) return said(error);
  refresh();
  return null;
}

export async function unlinkContact(community: unknown, contact: unknown): Promise<string | null> {
  await requireTool("physical");
  if (typeof community !== "string" || !isUuid(contact)) return "No such contact.";
  const db = await authClient();
  const { error } = await db.rpc("unlink_contact", { p_community: community, p_contact: contact });
  if (error) return said(error);
  refresh();
  return null;
}

export async function removeContact(id: unknown): Promise<string | null> {
  // Removing altogether is a developer's alone, as the database also holds.
  await requireViewer("developer");
  if (!isUuid(id)) return "No such contact.";
  const db = await authClient();
  const { error } = await db.rpc("remove_contact", { p_id: id });
  if (error) return said(error);
  refresh();
  return null;
}
