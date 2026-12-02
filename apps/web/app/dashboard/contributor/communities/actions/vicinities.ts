"use server";

// A community's vicinity on the dashboard, set by name as a tag is.

import { COMMUNITY_ID } from "@ws/db";
import { NOT_SAVED_SHORT } from "../../../../../content/errors";
import { authClient } from "../../../../../lib/auth/server";
import { VICINITY_ID, vicinityId } from "../../../../../lib/communities/vicinities";
import { requireTool } from "../../../_frame/access";
import { VICINITY_FIELDS } from "../fields";
import { refresh, refused, said } from "./common";

/**
 * The community's vicinity by its name: a name a vicinity already has joins it, a new name makes
 * one (its id minted here from the name, clear of every one taken), and no name leaves. The one
 * left is removed by the database once no community names it.
 */
export async function setCommunityVicinity(
  community: unknown,
  name: unknown,
): Promise<string | null> {
  await requireTool("physical");
  if (typeof community !== "string" || !COMMUNITY_ID.test(community)) return "No such community.";
  if (typeof name !== "string") return "A name.";
  const title = name.trim();
  const wrong = title ? refused(VICINITY_FIELDS, "title", title) : null;
  if (wrong) return wrong;
  const db = await authClient();
  const { data: taken, error: unread } = await db.from("community_vicinities").select("id");
  if (unread) return said(unread);
  const { error } = await db.rpc("set_community_vicinity", {
    p_community: community,
    p_title: title,
    p_id: vicinityId(
      title || "none",
      (taken ?? []).map((v) => v.id),
    ),
  });
  if (error) return said(error);
  refresh();
  return null;
}

/**
 * A vicinity's name or picture, set on its own sheet by whoever keeps its communities. A name
 * another vicinity has is refused, since a community joins a vicinity by its name; no picture
 * leaves its tile on the first of its communities' pictures.
 */
export async function saveVicinity(
  id: unknown,
  key: unknown,
  value: unknown,
): Promise<string | null> {
  await requireTool("physical");
  if (typeof id !== "string" || !VICINITY_ID.test(id)) return "No such vicinity.";
  if ((key !== "title" && key !== "image_url") || typeof value !== "string") return NOT_SAVED_SHORT;
  const next = value.trim();
  const wrong =
    key === "title"
      ? refused(VICINITY_FIELDS, "title", next) || (next ? null : "A name.")
      : next && !/^https:\/\/\S+$/.test(next)
        ? "A picture's address, starting with https://."
        : null;
  if (wrong) return wrong;
  const db = await authClient();
  const { error } = await db.rpc("save_vicinity", { p_id: id, p_patch: { [key]: next } });
  if (error) {
    if (error.message.includes("a vicinity has that name"))
      return "Another vicinity has that name.";
    return said(error);
  }
  refresh();
  return null;
}
