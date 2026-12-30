"use server";

// The Library's shelves on the dashboard: a section or a series added, a shelf's facts and
// order, the order of shelves and of one shelf's works, and a shelf removed.

import { isUuid, librarySlug, SHELF_CARD_LINES, SHELF_VISIBILITIES } from "@ws/db";
import { authClient, requireViewer } from "../../../../../lib/auth/server";
import { justMade } from "../../../../../lib/dashboard/coded";
import { shelfHref } from "../links";
import { refusal } from "./common";

/** Add a section (no parent) or a series within one, and say where its sheet is. */
async function addShelf(title: string, parent: string | null) {
  await requireViewer("contributor");
  const name = title.trim();
  if (!name || name.length > 200) return { error: "Name the shelf." };
  if (parent && !isUuid(parent)) return { error: "Choose its section." };
  const { data, error } = await (await authClient()).rpc("save_library_shelf", {
    p_revision: 0,
    p_data: { title: name, slug: librarySlug(name), ...(parent ? { parent } : {}) },
  });
  const why = refusal(error, false);
  return why || !data ? { error: why ?? "Not added." } : { href: shelfHref(justMade(data)) };
}

const SORTS = ["title", "position", "date_asc", "date_desc", "custom"];

export async function saveShelf(id: string, revision: number, key: string, value: string) {
  await requireViewer("contributor");
  if (!isUuid(id) || !["title", "description", "sort", "visibility", "card_line"].includes(key))
    return "Choose a fact to change.";
  if (key === "title" && (!value.trim() || value.length > 200)) return "Name the shelf.";
  if (key === "sort" && !SORTS.includes(value)) return "Choose an order.";
  if (key === "visibility" && !(SHELF_VISIBILITIES as readonly string[]).includes(value))
    return "Choose where it is shown.";
  if (key === "card_line" && !(SHELF_CARD_LINES as readonly string[]).includes(value))
    return "Choose what its cards say.";
  const { error } = await (await authClient()).rpc("save_library_shelf", {
    p_id: id,
    p_revision: revision,
    p_data: { [key]: value.trim() },
  });
  return refusal(error, false);
}

/** A run of siblings (the sections, or one section's series) in the order they were dropped. */
export async function reorderShelves(ids: unknown): Promise<string | null> {
  await requireViewer("contributor");
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every((id) => isUuid(id)))
    return "Choose the shelves to order.";
  const { error } = await (await authClient()).rpc("reorder_library_shelves", { p_ids: ids });
  return refusal(error, false);
}

/**
 * A run of one shelf's works in the order they were dropped, from where the run begins (the
 * page's first index), for a shelf in the custom order.
 */
export async function reorderWorks(
  shelf: string,
  ids: unknown,
  from: number,
): Promise<string | null> {
  await requireViewer("contributor");
  if (!isUuid(shelf) || !Array.isArray(ids) || ids.length === 0 || !ids.every((id) => isUuid(id)))
    return "Choose the works to order.";
  if (!Number.isInteger(from) || from < 0) return "Choose the works to order.";
  const { error } = await (await authClient()).rpc("reorder_library_works", {
    p_shelf: shelf,
    p_ids: ids,
    p_from: from,
  });
  return refusal(error, false);
}

export async function removeShelf(id: string) {
  await requireViewer("contributor");
  if (!isUuid(id)) return "Choose a shelf.";
  const { error } = await (await authClient()).rpc("remove_library_shelf", { p_id: id });
  return refusal(error, false);
}

/** Add section, as the add dialog calls it. */
export async function addSection(title: string) {
  return addShelf(title, null);
}

/** + Series within a section, bound to the section. */
export async function addSeries(section: string, title: string) {
  return addShelf(title, section);
}
