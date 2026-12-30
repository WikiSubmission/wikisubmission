"use server";

// The Library's authors on the dashboard: found by name, a work credited to one or uncredited,
// the capacity of a credit, an author added, named, and removed.

import { isUuid, librarySlug } from "@ws/db";
import { isCreditRole } from "@ws/db/contract";
import { authClient, requireViewer } from "../../../../../lib/auth/server";
import { justMade } from "../../../../../lib/dashboard/coded";
import { authorHref } from "../links";
import { credit, refusal } from "./common";

export async function searchAuthors(query: string) {
  await requireViewer("contributor");
  const { data, error } = await (await authClient())
    .from("library_authors")
    .select("id,name")
    .ilike("name", `%${query.slice(0, 100).replace(/[%_]/g, "")}%`)
    .order("name")
    .limit(100);
  if (error) throw error;
  return (data ?? []).map((a) => ({ value: a.id, label: a.name }));
}

/** Credit a work to an author, naming a new author first where none is chosen. */
export async function creditAuthor(work: string, author: string | null, name: string) {
  await requireViewer("contributor");
  if (!isUuid(work)) return { error: "Choose a work." };
  const done = await credit(await authClient(), work, author, name);
  return "error" in done ? done : { href: authorHref(justMade(done.id)) };
}

export async function uncreditAuthor(work: string, author: string) {
  await requireViewer("contributor");
  if (!isUuid(work) || !isUuid(author)) return "Choose an author.";
  const { error } = await (await authClient()).rpc("set_library_author", {
    p_work: work,
    p_author: author,
    p_link: false,
  });
  return refusal(error);
}

/** The capacity a work credits an author in: author, translator, editor or speaker. */
export async function setAuthorRole(work: string, author: string, role: string) {
  await requireViewer("contributor");
  if (!isUuid(work) || !isUuid(author)) return "Choose an author.";
  if (!isCreditRole(role)) return "Choose a role.";
  const { error } = await (await authClient()).rpc("set_library_author_role", {
    p_work: work,
    p_author: author,
    p_role: role,
  });
  return refusal(error);
}

export async function addAuthor(name: string) {
  await requireViewer("contributor");
  const given = name.trim();
  if (!given || given.length > 500) return { error: "Name the author." };
  const { data, error } = await (await authClient()).rpc("save_library_author", {
    p_revision: 0,
    p_name: given,
    p_slug: librarySlug(given),
  });
  const why = refusal(error);
  return why || !data ? { error: why ?? "Not added." } : { href: authorHref(justMade(data)) };
}

export async function renameAuthor(id: string, revision: number, name: string) {
  await requireViewer("contributor");
  if (!isUuid(id) || !name.trim() || name.length > 500) return "Name the author.";
  const { error } = await (await authClient()).rpc("save_library_author", {
    p_id: id,
    p_revision: revision,
    p_name: name.trim(),
    p_slug: librarySlug(name),
  });
  return refusal(error);
}

export async function removeAuthor(id: string) {
  await requireViewer("contributor");
  if (!isUuid(id)) return "Choose an author.";
  const { error } = await (await authClient()).rpc("remove_library_author", { p_id: id });
  return refusal(error);
}
