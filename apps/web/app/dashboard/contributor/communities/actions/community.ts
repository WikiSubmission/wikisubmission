"use server";

// A community on the dashboard: added from a city, a field of it set, its disclaimer, its removal,
// and one of its edits taken back.

import { COMMUNITY_ID, communityId, isUuid, type Json } from "@ws/db";
import { NOT_SAVED_SHORT } from "../../../../../content/errors";
import { authClient, requireViewer } from "../../../../../lib/auth/server";
import { communityAreas } from "../../../../../lib/communities";
import { areaOf } from "../../../../../lib/communities/areas";
import { geocode } from "../../../../../lib/geocode";
import { requireTool } from "../../../_frame/access";
import { COMMUNITY_FIELDS } from "../fields";
import { undoOf } from "../history";
import { communityHref } from "../links";
import { refresh, refused, said, takenIds } from "./common";

/**
 * A new community from a city, placed by Google where the key is set, with its id minted from the
 * name. The value is a suggestion's place id or the words typed; the name is the words shown, up
 * to the first comma (Los Angeles from "Los Angeles, CA, USA"). Answers with the sheet's address,
 * or what went wrong.
 */
export async function addCommunity(
  value: unknown,
  _chosen?: unknown,
  shown?: unknown,
): Promise<{ href: string } | { error: string }> {
  await requireTool("physical");
  if (typeof value !== "string" || !value.trim()) return { error: "A city." };
  const words = (typeof shown === "string" && shown.trim()) || value;
  const name = (words.split(",")[0] ?? words).trim();
  const wrong = refused(COMMUNITY_FIELDS, "name", name);
  if (wrong) return { error: wrong };
  const db = await authClient();
  let taken: string[];
  try {
    taken = await takenIds(db);
  } catch (unread) {
    return { error: said(unread as { code?: string; message: string }) };
  }
  // The groups' own address under /communities is no community's; the database refuses it too.
  const reserved = ["online", "sitemap", "areas"];
  const id = communityId(name, [...reserved, ...taken]);
  const g = await geocode(value).catch(() => null);
  const patch = {
    name,
    ...(g
      ? {
          address: g.address,
          locality: g.locality,
          region: g.region,
          country: g.country,
          latitude: g.latitude,
          longitude: g.longitude,
          place_id: g.placeId,
          time_zone: g.timeZone,
          area: areaOf(g.country, await communityAreas()),
        }
      : {}),
  };
  const { error } = await db.rpc("save_community", { p_id: id, p_patch: patch, p_fresh: true });
  if (error) return { error: said(error) };
  refresh();
  return { href: communityHref(id) };
}

/** One field of a community; a new place is placed again. */
export async function setCommunity(
  id: unknown,
  key: unknown,
  value: unknown,
): Promise<string | null> {
  await requireTool("physical");
  if (typeof id !== "string" || !COMMUNITY_ID.test(id)) return "No such community.";
  if (typeof key !== "string" || typeof value !== "string") return NOT_SAVED_SHORT;
  const wrong =
    key === "image_url"
      ? value && !/^https:\/\/\S+$/.test(value)
        ? "A picture's address, starting with https://."
        : null
      : refused(COMMUNITY_FIELDS, key, value);
  if (wrong) return wrong;
  // A map that could not be reached is not an address that matched nothing: the community keeps
  // the place it had, whole, rather than take the new words beside the old city and zone.
  const placed =
    key === "address"
      ? await geocode(value).then(
          (g) => ({ g }),
          () => null,
        )
      : { g: null };
  if (!placed) return "The map could not be reached, so the address was not changed. Try again.";
  const db = await authClient();
  const patch =
    key === "address"
      ? await (async () => {
          const g = placed.g;
          return g
            ? {
                address: g.address,
                locality: g.locality,
                region: g.region,
                country: g.country,
                latitude: g.latitude,
                longitude: g.longitude,
                place_id: g.placeId,
                time_zone: g.timeZone,
                area: areaOf(g.country, await communityAreas()),
              }
            : { address: value, latitude: null, longitude: null, place_id: "" };
        })()
      : key === "published"
        ? { published: value === "true" }
        : { [key]: value };
  const { error } = await db.rpc("save_community", { p_id: id, p_patch: patch });
  if (error) return said(error);
  refresh();
  return null;
}

/**
 * Whether a community's or a group's page carries the disclaimer that its listing is its
 * organizers'. Turning it off says WikiSubmission stands behind the listing, so it is an admin's
 * alone, as the database also holds (`set_community_disclaimer`).
 */
export async function setDisclaimer(
  kind: unknown,
  id: unknown,
  on: unknown,
): Promise<string | null> {
  await requireViewer("admin");
  if (kind !== "physical" && kind !== "online") return NOT_SAVED_SHORT;
  if (typeof id !== "string" || typeof on !== "boolean") return NOT_SAVED_SHORT;
  const db = await authClient();
  const { error } = await db.rpc("set_community_disclaimer", {
    p_kind: kind,
    p_id: id,
    p_on: on,
  });
  if (error) return said(error);
  refresh();
  return null;
}

const ID_SHAPE =
  "Lowercase letters, digits and single hyphens between them, starting with a letter, at most 32.";

/** What a refused id says: one in use, as an id or another's other id, or one of the site's. */
const idRefused = (error: { code?: string; message: string }) =>
  error.code === "23505"
    ? "That id is taken."
    : error.code === "23514"
      ? "That id is kept for the site's own pages."
      : said(error);

/**
 * A community's id changed, a developer's alone as the database also holds: its address under
 * /communities moves with it, everything that names it follows, and the old id stays as one of
 * its other ids, so the old address goes on opening it. Answers with the sheet's new address, or
 * what went wrong.
 */
export async function changeCommunityId(
  id: unknown,
  next: unknown,
): Promise<{ href: string } | { error: string }> {
  await requireViewer("developer");
  if (typeof id !== "string" || !COMMUNITY_ID.test(id)) return { error: "No such community." };
  if (typeof next !== "string" || !COMMUNITY_ID.test(next)) return { error: ID_SHAPE };
  if (next === id) return { error: "A different id." };
  const db = await authClient();
  const { error } = await db.rpc("change_community_id", { p_id: id, p_new: next });
  if (error) return { error: idRefused(error) };
  refresh();
  return { href: communityHref(next) };
}

/**
 * A community's other ids, set whole from the sheet: one added, or one taken off. Each is an
 * address that opens the community beside its own, so they are a developer's alone, as its id is.
 */
export async function setCommunityAliases(id: unknown, aliases: unknown): Promise<string | null> {
  await requireViewer("developer");
  if (typeof id !== "string" || !COMMUNITY_ID.test(id)) return "No such community.";
  if (!Array.isArray(aliases) || !aliases.every((a) => typeof a === "string"))
    return NOT_SAVED_SHORT;
  if (!aliases.every((a) => COMMUNITY_ID.test(a))) return ID_SHAPE;
  const db = await authClient();
  const { error } = await db.rpc("set_community_aliases", { p_id: id, p_aliases: aliases });
  if (error) return idRefused(error);
  refresh();
  return null;
}

/**
 * A community's own id removed, where it has another to stand in its place: `next`, one of its
 * other ids, becomes its id, and the old one is taken off rather than kept. Should the second
 * step fail, the old id is left among the others, where it can be removed again. Answers as a
 * change of id does.
 */
export async function removeCommunityId(
  id: unknown,
  next: unknown,
): Promise<{ href: string } | { error: string }> {
  await requireViewer("developer");
  if (typeof id !== "string" || typeof next !== "string") return { error: NOT_SAVED_SHORT };
  const db = await authClient();
  const { data: row, error: unread } = await db
    .from("communities")
    .select("aliases")
    .eq("id", id)
    .maybeSingle();
  if (unread) return { error: said(unread) };
  if (!row?.aliases.includes(next)) return { error: "No such id." };
  const changed = await changeCommunityId(id, next);
  if ("error" in changed) return changed;
  const { error } = await db.rpc("set_community_aliases", {
    p_id: next,
    p_aliases: row.aliases.filter((a) => a !== next),
  });
  if (error) return { error: idRefused(error) };
  refresh();
  return changed;
}

export async function removeCommunity(id: unknown): Promise<string | null> {
  // Removing altogether is a developer's alone, as the database also holds.
  await requireViewer("developer");
  if (typeof id !== "string") return "No such community.";
  const db = await authClient();
  const { error } = await db.rpc("remove_community", { p_id: id });
  if (error) return said(error);
  refresh();
  return null;
}

/**
 * One of a community's edits taken back, named by its first change: the save or link that undoes
 * it, read again from the log here rather than trusted from the page, so only an edit that still
 * stands goes back. It is checked and logged as any edit is, so a revert can itself be reverted.
 */
export async function revertEdit(community: unknown, id: unknown): Promise<string | null> {
  await requireTool("physical");
  if (typeof community !== "string" || !COMMUNITY_ID.test(community) || !isUuid(id))
    return "Not reverted.";
  const undo = await undoOf(community, id);
  if (!undo) return "Changed since; not reverted.";
  const db = await authClient();
  // The check and the undo are one transaction: another contributor's change that landed since
  // the log was read is refused there (40001) rather than undone with this edit.
  const { error } = await db.rpc("revert_community_edit", {
    p_table: undo.table,
    p_key: undo.key,
    p_expect: undo.expect,
    p_fn: undo.fn,
    p_args: undo.args as Json,
  });
  if (error?.code === "40001") return "Changed since; not reverted.";
  if (error) return said(error);
  refresh();
  return null;
}

/** The communities of one area in a new order, as the public page then sets them. */
export async function reorderCommunities(ids: unknown): Promise<string | null> {
  await requireTool("physical");
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string" && COMMUNITY_ID.test(id)))
    return NOT_SAVED_SHORT;
  const db = await authClient();
  const { error } = await db.rpc("reorder_communities", { p_ids: ids });
  if (error) return said(error);
  refresh();
  return null;
}
