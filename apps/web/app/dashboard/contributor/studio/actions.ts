"use server";

// Studio's saves. The database checks the Studio grant again on every one, and what a live file
// must have.

import { isUuid } from "@ws/db";
import { site } from "@ws/site";
import { revalidatePath } from "next/cache";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { authClient, requireViewer } from "../../../../lib/auth/server";
import { NEWER_CHANGE } from "../../../../lib/dashboard/refusals";
import { tabById, toolById } from "../../../../lib/dashboard/tools";
import { type Asset, BUCKET, isShelf, type Shelf, stillOf } from "../../../../lib/studio";
import {
  type Access,
  type AlbumPatch,
  type FeaturedAt,
  type FileChange,
  gapsOf,
  MOST_TOGETHER,
  type Told,
} from "./filing";

type Why = string | null;

const NOT_REMOVED = "Not deleted. Try again.";
const TAKEN = "There is already a collection of that name here.";
const LONG = "A collection's name is 1 to 120 characters.";

function refused(error: { code?: string; message: string }): string {
  if (error.code === "42501") return "Not yours to change.";
  if (error.code === "40001") return NEWER_CHANGE;
  if (error.code === "23514") return "That collection is for another kind of file.";
  console.error("studio:", error);
  return NOT_SAVED_SHORT;
}

/** A recitation's suras are in Studio, where they stand and in what order as the recitation says. */
const THEIRS = "Its recitation decides that.";

/** Those among these files that are a recitation's suras. */
async function surasAmong(db: Awaited<ReturnType<typeof authClient>>, ids: string[]) {
  const { data, error } = await db.from("quran_reciter_assets").select("asset").in("asset", ids);
  if (error) throw error;
  return new Set(data.map((s) => s.asset));
}

function reread() {
  revalidatePath(tabById("studio").href, "layout");
}

/**
 * Changes to one file or many. Each is laid over the file as it stands now, so a change says only
 * what it touches. What was refused does not hold back the rest, and is counted in the reason.
 */
export async function saveFiles(changes: FileChange[]): Promise<Why> {
  await requireViewer(toolById("studio").minimum);
  if (
    !Array.isArray(changes) ||
    changes.length > MOST_TOGETHER ||
    !changes.every((c) => isUuid(c?.id))
  )
    return NOT_SAVED_SHORT;
  if (!changes.length) return null;
  const db = await authClient();
  const { data, error } = await db
    .from("studio_assets")
    .select("*")
    .in(
      "id",
      changes.map((c) => c.id),
    );
  if (error) return refused(error);
  const rows = new Map(data.map((a) => [a.id, a]));
  const suras = await surasAmong(
    db,
    data.map((a) => a.id),
  );

  const save = async ({ id, patch }: FileChange): Promise<Why> => {
    const was = rows.get(id);
    if (!was) return "Gone since the page was drawn.";
    const a: Asset = { ...was, ...patch };
    if (suras.has(id) && (a.state !== was.state || a.album !== was.album || a.place !== was.place))
      return THEIRS;
    if (!a.title.trim()) return "It needs a name.";
    if (a.state === "review" && gapsOf(a).length)
      return was.state === "review"
        ? "A live file keeps all it needs. Take it down first."
        : "It still needs something before it is live.";
    const { error: failed } = await db.rpc("save_studio_asset", {
      p_id: id,
      p_updated: was.updated_at,
      p_title: a.title,
      p_medium: a.medium,
      p_kind: a.kind,
      p_description: a.description,
      p_credit: a.credit,
      p_source: a.source,
      p_archival: a.archival,
      p_origin: a.origin,
      p_rights: a.rights,
      p_terms: a.terms,
      p_subjects: a.subjects,
      p_themes: a.themes,
      p_moods: a.moods,
      p_uses: a.uses,
      p_details: a.details,
      p_state: a.state,
      p_album: a.album,
      ...(a.place ? { p_place: a.place } : {}),
      p_style: a.style,
    });
    return failed ? refused(failed) : null;
  };

  const reasons: string[] = [];
  // A few at a time, so a hundred files do not take every connection there is.
  for (let i = 0; i < changes.length; i += 8)
    for (const why of await Promise.all(changes.slice(i, i + 8).map(save)))
      if (why) reasons.push(why);
  if (reasons.length < changes.length) reread();
  if (!reasons.length) return null;
  return changes.length === 1
    ? (reasons[0] ?? NOT_SAVED_SHORT)
    : `${reasons.length} of ${changes.length} not saved. ${reasons[0]}`;
}

/** Whether all of a file arrived, for one whose upload stopped as it ended. */
export async function finishFile(id: string): Promise<Why> {
  await requireViewer(toolById("studio").minimum);
  if (!isUuid(id)) return NOT_SAVED_SHORT;
  const db = await authClient();
  const { error } = await db.rpc("finish_studio_asset", { p_id: id });
  if (error)
    return error.code === "42501"
      ? refused(error)
      : "Not all of it is here. Choose the file again.";
  reread();
  return null;
}

/** Starts a collection in a category, kept by whoever starts it: its id, or why not. */
export async function startAlbum(
  shelf: Shelf,
  title: string,
): Promise<{ id: string } | { why: string }> {
  await requireViewer(toolById("studio").minimum);
  const name = String(title).trim();
  if (!isShelf(shelf)) return { why: NOT_SAVED_SHORT };
  if (!name || name.length > 120) return { why: LONG };
  const db = await authClient();
  const { data, error } = await db.rpc("start_studio_album", {
    p_shelf: shelf,
    p_title: name,
  });
  if (error) return { why: error.code === "23505" ? TAKEN : refused(error) };
  reread();
  return { id: data };
}

/** Changes what is said of a collection, laid over it as it stands; the files that said the same follow. */
export async function saveAlbum(id: string, patch: AlbumPatch): Promise<Why> {
  await requireViewer(toolById("studio").minimum);
  if (!isUuid(id)) return NOT_SAVED_SHORT;
  const db = await authClient();
  const { data: was, error: unread } = await db
    .from("studio_albums")
    .select("title,open,ai_label,credit,source,rights,terms")
    .eq("id", id)
    .maybeSingle();
  if (unread) return refused(unread);
  if (!was) return "Gone since the page was drawn.";
  const a = { ...was, ...patch };
  const name = a.title.trim();
  if (!name || name.length > 120) return LONG;
  if ([a.credit, a.source, a.terms].some((v) => v.length > 300)) return "At most 300 characters.";
  const { error } = await db.rpc("save_studio_album", {
    p_id: id,
    p_title: name,
    p_open: a.open,
    p_credit: a.credit,
    p_source: a.source,
    p_rights: a.rights,
    p_terms: a.terms,
    p_ai_label: a.ai_label,
  });
  if (error) return error.code === "23505" ? TAKEN : refused(error);
  reread();
  return null;
}

export async function setAccess(id: string, access: Access): Promise<Why> {
  await requireViewer(toolById("studio").minimum);
  if (!isUuid(id)) return NOT_SAVED_SHORT;
  const db = await authClient();
  const { error } = await db.rpc("set_studio_access", { p_id: id, p_access: access });
  if (error) return refused(error);
  reread();
  return null;
}

export async function setInvite(id: string, member: string, invited: boolean): Promise<Why> {
  await requireViewer(toolById("studio").minimum);
  if (!isUuid(id) || !isUuid(member)) return NOT_SAVED_SHORT;
  const db = await authClient();
  const { error } = await db.rpc("set_studio_invite", {
    p_id: id,
    p_member: member,
    p_invited: invited,
  });
  if (error) return refused(error);
  reread();
  return null;
}

/** Changes what a collection says of itself on its page, laid over it as it stands. */
export async function describeAlbum(id: string, patch: Partial<Told>): Promise<Why> {
  await requireViewer(toolById("studio").minimum);
  if (!isUuid(id)) return NOT_SAVED_SHORT;
  const db = await authClient();
  const { data: was, error: unread } = await db
    .from("studio_albums")
    .select("about,contributors,link")
    .eq("id", id)
    .maybeSingle();
  if (unread) return refused(unread);
  if (!was) return "Gone since the page was drawn.";
  const { about, contributors, link } = { ...was, ...patch };
  if (about.trim().length > 2000) return "At most 2,000 characters.";
  if (contributors.length > 40) return "At most 40 collaborators.";
  if (contributors.some((c) => !c.trim() || c.trim().length > 120))
    return "A name has 1 to 120 characters.";
  if (link && !/^https:\/\/[^\s/]+\.\S+$/.test(link)) return "A link starts with https://.";
  if (link.length > 500) return "At most 500 characters.";
  const { error } = await db.rpc("describe_studio_album", {
    p_id: id,
    p_about: about,
    p_contributors: contributors,
    p_link: link,
  });
  if (error) return refused(error);
  reread();
  return null;
}

/** Removes a collection that holds nothing. */
export async function removeAlbum(id: string): Promise<Why> {
  await requireViewer(toolById("studio").minimum);
  if (!isUuid(id)) return NOT_SAVED_SHORT;
  const db = await authClient();
  const { error } = await db.rpc("remove_studio_album", { p_id: id });
  if (error) return error.code === "23503" ? "Move or delete all files first." : refused(error);
  reread();
  return null;
}

/**
 * Deletes files for good, their bytes and stills first and then their records, which the database holds to:
 * one stopped partway is only pressed again. A live file is taken down before it can go.
 */
export async function removeFiles(ids: string[]): Promise<Why> {
  await requireViewer(toolById("studio").minimum);
  if (!Array.isArray(ids) || !ids.length || ids.length > MOST_TOGETHER || !ids.every(isUuid))
    return NOT_REMOVED;
  const db = await authClient();
  if ((await surasAmong(db, ids)).size) return THEIRS;
  const { data: live, error } = await db
    .from("studio_assets")
    .select("id")
    .in("id", ids)
    .eq("state", "review")
    .limit(1);
  if (error) return refused(error);
  if (live.length)
    return ids.length === 1 ? "Take it down first." : "Take down the live ones first.";
  const { error: kept } = await db.storage
    .from(BUCKET)
    .remove(ids.flatMap((id) => [id, stillOf(id)]));
  if (kept) {
    console.error("studio:", kept);
    return NOT_REMOVED;
  }
  let left = 0;
  for (let i = 0; i < ids.length; i += 8)
    for (const { error: failed } of await Promise.all(
      ids.slice(i, i + 8).map((id) => db.rpc("remove_studio_asset", { p_id: id })),
    ))
      if (failed) {
        left += 1;
        console.error("studio:", failed);
      }
  if (left < ids.length) reread();
  if (!left) return null;
  return ids.length === 1 ? NOT_REMOVED : `${left} of ${ids.length} not deleted.`;
}

/**
 * Features a live file or a collection on Studio's front, or lets it go. `was` gives back the place
 * and the date it had, for an Undo.
 */
export async function setFeatured(
  id: string,
  featured: boolean,
  was: FeaturedAt | null = null,
): Promise<Why> {
  await requireViewer(toolById("studio").minimum);
  if (!isUuid(id)) return NOT_SAVED_SHORT;
  const db = await authClient();
  const { error } = await db.rpc("feature_in_studio", {
    p_id: id,
    p_featured: featured === true,
    ...(was?.place ? { p_place: was.place } : {}),
    ...(was ? { p_at: was.at } : {}),
  });
  if (error) return error.code === "23514" ? "Make it live first." : refused(error);
  reread();
  revalidatePath(site.studio, "layout");
  return null;
}

/** Sets the order of what is featured by hand, or, with none named, by date again. */
export async function orderFeatured(ids: string[]): Promise<Why> {
  await requireViewer(toolById("studio").minimum);
  if (!Array.isArray(ids) || !ids.every(isUuid)) return NOT_SAVED_SHORT;
  const db = await authClient();
  const { error } = await db.rpc("order_studio_featured", { p_ids: ids });
  if (error) return refused(error);
  reread();
  revalidatePath(site.studio, "layout");
  return null;
}

export async function orderShelves(shelves: Shelf[]): Promise<Why> {
  await requireViewer(toolById("studio").minimum);
  const db = await authClient();
  const { error } = await db.rpc("order_studio_shelves", { p_shelves: shelves });
  if (error) return refused(error);
  reread();
  revalidatePath(site.studio, "layout");
  return null;
}
export async function sortAlbum(id: string, sort: string): Promise<Why> {
  await requireViewer(toolById("studio").minimum);
  const db = await authClient();
  const { error } = await db.rpc("sort_studio_album", { p_id: id, p_sort: sort });
  if (error) return refused(error);
  reread();
  revalidatePath(site.studio, "layout");
  return null;
}

export async function standAlbum(id: string, files: string[], live: boolean): Promise<Why> {
  await requireViewer(toolById("studio").minimum);
  const db = await authClient();
  const { data: recitation, error: unread } = await db
    .from("quran_reciter_albums")
    .select("reciter")
    .eq("album", id)
    .maybeSingle();
  if (unread) return refused(unread);
  if (recitation) return THEIRS;
  const { error } = await db.rpc("stand_studio_album", { p_id: id, p_files: files, p_live: live });
  if (error)
    return error.code === "23514" ? "Check the file details before publishing." : refused(error);
  reread();
  revalidatePath(site.studio, "layout");
  return null;
}
