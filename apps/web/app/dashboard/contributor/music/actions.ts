"use server";

import { isUuid } from "@ws/db";
import { slug } from "@ws/db/contract";
import { revalidatePath } from "next/cache";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { authClient, requireViewer } from "../../../../lib/auth/server";
import { GONE, NOT_YOURS, type Refusal, refusalOf } from "../../../../lib/dashboard/refusals";
import { tabById, toolById } from "../../../../lib/dashboard/tools";
import { MUSIC_BUCKET, RIGHTS } from "../../../../lib/music";
import { artistSheet, genreSheet, trackSheet } from "./links";

/** The database's refusals, in the dashboard's words. */
const REFUSALS: ReadonlyArray<Refusal> = [
  ["once its file is in", "Add the recording first."],
  ["once its rights are said", "Say why it may be shared first."],
  ["named in the note", "Name the permission or the license in Credit or license."],
  ["an artist with tracks stays", "Their tracks need another artist first."],
  ["a track is by someone", "A track needs an artist."],
  ["credited once", "That artist is credited already."],
  ["featured once it is published", "Publish it first."],
  ["unpublished before it is removed", "Unpublish it first."],
  NOT_YOURS,
  GONE,
];

function said(error: { message: string }): string {
  const known = refusalOf(error, REFUSALS);
  if (!known) console.error("music:", error);
  return known ?? NOT_SAVED_SHORT;
}

/** The section's tables and sheets. The public pages read per request. */
const refresh = () => revalidatePath(tabById("music").href, "layout");

const gate = () => requireViewer(toolById("music-tracks").minimum);

/** Words of at most `max` characters, trimmed, or what is wrong with them. */
function words(value: unknown, max: number, needed: string | null): string | { error: string } {
  if (typeof value !== "string") return { error: NOT_SAVED_SHORT };
  const v = value.trim();
  if (needed && !v) return { error: needed };
  if (v.length > max) return { error: `At most ${max} characters.` };
  return v;
}

async function save(
  fn: "save_music_track" | "save_music_artist" | "save_music_genre",
  id: string | null,
  patch: Record<string, unknown>,
): Promise<{ id: string } | { error: string }> {
  const { data, error } = await (await authClient()).rpc(fn, {
    // A new record has no id yet.
    p_id: id as string,
    p_patch: patch as never,
  });
  if (error) return { error: said(error) };
  refresh();
  return { id: data };
}

/** Removes a file the bucket no longer needs; one left behind is only space. */
async function discard(path: string | null | undefined) {
  if (!path) return;
  const { error } = await (await authClient()).storage.from(MUSIC_BUCKET).remove([path]);
  if (error) console.error(`music: ${path} was not removed`, error);
}

/* Tracks */

/** What Add a track's artist choice holds when a new artist is named in it. */
export type FirstArtist = { id: string } | { name: string };

/** What the New track steps hand over: the track's facts, all at once. */
export interface NewTrack {
  title: string;
  artist: FirstArtist;
  genre: string;
  released: string;
  rights: string;
  rightsNote: string;
  lyrics: string;
}

/**
 * A new track made whole from the New track steps: its title and first artist (one already here
 * or a new one named then), and whatever else was given of its genre, the day it came out, why
 * it may be shared with its credit or license, and its lyrics, in one save. Its recording and
 * cover are sent to its folder once it exists, since the folder is named for it. Returns its id.
 */
export async function createTrack(input: NewTrack): Promise<{ id: string } | { error: string }> {
  await gate();
  const t = words(input.title, 200, "The track's title.");
  if (typeof t !== "string") return t;
  const note = words(input.rightsNote, 1000, null);
  if (typeof note !== "string") return note;
  const lyrics = words(input.lyrics, 20000, null);
  if (typeof lyrics !== "string") return lyrics;
  if (input.released && !/^\d{4}-\d{2}-\d{2}$/.test(input.released))
    return { error: "A date, such as 2024-05-01." };
  if (input.genre && !isUuid(input.genre)) return { error: NOT_SAVED_SHORT };
  if (input.rights && !RIGHTS.some((r) => r.value === input.rights))
    return { error: NOT_SAVED_SHORT };
  let by: string;
  if ("name" in input.artist) {
    const n = words(input.artist.name, 120, "The new artist's name.");
    if (typeof n !== "string") return n;
    const made = await save("save_music_artist", null, { name: n, slug: slug(n) || "artist" });
    if ("error" in made) return made;
    by = made.id;
  } else if (typeof input.artist.id === "string" && isUuid(input.artist.id)) by = input.artist.id;
  else return { error: "Choose an artist." };
  return save("save_music_track", null, {
    title: t,
    slug: slug(t) || "track",
    artists: [by],
    ...(input.genre ? { genre_id: input.genre } : {}),
    ...(input.released ? { released: input.released } : {}),
    ...(input.rights ? { rights: input.rights } : {}),
    ...(note ? { rights_note: note } : {}),
    ...(lyrics ? { lyrics } : {}),
  });
}

/** One of a track's facts. */
export async function setTrack(id: unknown, key: unknown, value: unknown): Promise<string | null> {
  await gate();
  if (typeof id !== "string" || !isUuid(id) || typeof value !== "string") return NOT_SAVED_SHORT;
  let next: string | number | null;
  if (key === "title") {
    const t = words(value, 200, "The track's title.");
    if (typeof t !== "string") return t.error;
    next = t;
  } else if (key === "genre_id") {
    if (value && !isUuid(value)) return "Choose a genre.";
    next = value || null;
  } else if (key === "released") {
    const d = value.trim();
    if (d && !(/^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`))))
      return "A date, such as 2024-05-01.";
    next = d || null;
  } else if (key === "rights") {
    if (!RIGHTS.some((r) => r.value === value)) return "Choose why it may be shared.";
    next = value;
  } else if (key === "rights_note") {
    const t = words(value, 1000, null);
    if (typeof t !== "string") return t.error;
    next = t;
  } else if (key === "lyrics") {
    const t = words(value, 20000, null);
    if (typeof t !== "string") return t.error;
    next = t;
  } else return NOT_SAVED_SHORT;
  const saved = await save("save_music_track", id, { [key]: next ?? "" });
  return "error" in saved ? saved.error : null;
}

/**
 * A track's recording, sent to the bucket from the browser: its place there and its length, read
 * from the file. The recording it replaces stays in the bucket, as media is kept; a file no track
 * names is a sweep's to remove.
 */
export async function setTrackFile(
  id: unknown,
  path: unknown,
  seconds: unknown,
): Promise<string | null> {
  await gate();
  if (
    typeof id !== "string" ||
    !isUuid(id) ||
    typeof path !== "string" ||
    !path.startsWith(`tracks/${id}/`) ||
    typeof seconds !== "number" ||
    !(seconds > 0)
  )
    return NOT_SAVED_SHORT;
  const saved = await save("save_music_track", id, {
    audio_path: path,
    duration: Math.max(1, Math.round(seconds)),
  });
  return "error" in saved ? saved.error : null;
}

/* A track's artists, in order: the first leads. */

async function creditsOf(track: string): Promise<string[] | null> {
  const { data, error } = await (await authClient())
    .from("music_track_artists")
    .select("artist_id, position")
    .eq("track_id", track)
    .order("position");
  return error ? null : data.map((c) => c.artist_id);
}

async function credit(track: string, list: string[]): Promise<string | null> {
  const saved = await save("save_music_track", track, { artists: list });
  return "error" in saved ? saved.error : null;
}

/** An artist already here credited on a track, after those it names. */
export async function creditArtist(track: unknown, artist: unknown): Promise<string | null> {
  await gate();
  if (typeof track !== "string" || !isUuid(track) || typeof artist !== "string" || !isUuid(artist))
    return NOT_SAVED_SHORT;
  const now = await creditsOf(track);
  if (!now) return NOT_SAVED_SHORT;
  return credit(track, [...now, artist]);
}

/** A new artist by name, made and credited on a track at once. */
export async function creditNewArtist(
  track: unknown,
  name: unknown,
): Promise<{ href: string } | { error: string }> {
  await gate();
  if (typeof track !== "string" || !isUuid(track)) return { error: NOT_SAVED_SHORT };
  const n = words(name, 120, "The artist's name.");
  if (typeof n !== "string") return n;
  const made = await save("save_music_artist", null, { name: n, slug: slug(n) || "artist" });
  if ("error" in made) return made;
  const failed = await creditArtist(track, made.id);
  return failed ? { error: failed } : { href: trackSheet(track) };
}

/** An artist's credit taken off a track, or moved a place earlier. */
export async function changeCredit(
  track: unknown,
  artist: unknown,
  change: unknown,
): Promise<string | null> {
  await gate();
  if (typeof track !== "string" || !isUuid(track) || typeof artist !== "string")
    return NOT_SAVED_SHORT;
  const now = await creditsOf(track);
  const i = now?.indexOf(artist) ?? -1;
  if (!now || i === -1) return "Gone since the page was drawn.";
  if (change === "remove")
    return credit(
      track,
      now.filter((a) => a !== artist),
    );
  if (change === "earlier" && i > 0) {
    const next = [...now];
    [next[i - 1], next[i]] = [next[i] as string, next[i - 1] as string];
    return credit(track, next);
  }
  return NOT_SAVED_SHORT;
}

/** A track's cover, sent from the browser, or none; the one it replaces stays, as a recording does. */
export async function setTrackCover(id: unknown, path: unknown): Promise<string | null> {
  await gate();
  if (
    typeof id !== "string" ||
    !isUuid(id) ||
    typeof path !== "string" ||
    (path !== "" && !path.startsWith(`tracks/${id}/`))
  )
    return NOT_SAVED_SHORT;
  const saved = await save("save_music_track", id, { cover_path: path });
  return "error" in saved ? saved.error : null;
}

/** Whether a published track leads Music's Featured row. */
export async function setTrackFeatured(id: unknown, next: unknown): Promise<string | null> {
  await gate();
  if (typeof id !== "string" || !isUuid(id) || typeof next !== "boolean") return NOT_SAVED_SHORT;
  const saved = await save("save_music_track", id, { featured: next });
  return "error" in saved ? saved.error : null;
}

/** Whether listeners hear a track: once its recording is in and why it may be shared is said. */
export async function setTrackPublished(id: unknown, next: unknown): Promise<string | null> {
  await gate();
  if (typeof id !== "string" || !isUuid(id) || typeof next !== "boolean") return NOT_SAVED_SHORT;
  const saved = await save("save_music_track", id, { published: next });
  return "error" in saved ? saved.error : null;
}

/**
 * A track removed. The database removes only a track listeners do not hear, so one that is live
 * is taken off the site first, in the same step: the person confirmed removing it, which is the
 * greater of the two. Its recording and cover stay in the bucket, as media is kept; a file no
 * track names is a sweep's to remove.
 */
export async function removeTrack(id: unknown): Promise<string | null> {
  await gate();
  if (typeof id !== "string" || !isUuid(id)) return "Not removed.";
  const db = await authClient();
  const { data: track } = await db
    .from("music_tracks")
    .select("published")
    .eq("id", id)
    .maybeSingle();
  if (track?.published) {
    const hidden = await save("save_music_track", id, { published: false });
    if ("error" in hidden) return hidden.error;
  }
  const { error } = await db.rpc("remove_music_track", { p_id: id });
  if (error) return said(error);
  refresh();
  return null;
}

/* Artists */

/** A new artist by name. */
export async function addArtist(name: unknown): Promise<{ href: string } | { error: string }> {
  await gate();
  const n = words(name, 120, "The artist's name.");
  if (typeof n !== "string") return n;
  const made = await save("save_music_artist", null, { name: n, slug: slug(n) || "artist" });
  return "error" in made ? made : { href: artistSheet(made.id) };
}

/** An artist's name, or their bio. */
export async function setArtist(id: unknown, key: unknown, value: unknown): Promise<string | null> {
  await gate();
  if (typeof id !== "string" || !isUuid(id)) return NOT_SAVED_SHORT;
  const v =
    key === "name"
      ? words(value, 120, "The artist's name.")
      : key === "bio"
        ? words(value, 2000, null)
        : { error: NOT_SAVED_SHORT };
  if (typeof v !== "string") return v.error;
  const saved = await save("save_music_artist", id, { [key as string]: v });
  return "error" in saved ? saved.error : null;
}

/** An artist's picture, sent from the browser, or none; the one it replaces is removed. */
export async function setArtistPicture(id: unknown, path: unknown): Promise<string | null> {
  await gate();
  if (
    typeof id !== "string" ||
    !isUuid(id) ||
    typeof path !== "string" ||
    (path !== "" && !path.startsWith(`artists/${id}/`))
  )
    return NOT_SAVED_SHORT;
  const { data: was } = await (await authClient())
    .from("music_artists")
    .select("image_path")
    .eq("id", id)
    .maybeSingle();
  const saved = await save("save_music_artist", id, { image_path: path });
  if ("error" in saved) return saved.error;
  if (was?.image_path && was.image_path !== path) await discard(was.image_path);
  return null;
}

/** An artist removed, once no track is theirs, and their picture with them. */
export async function removeArtist(id: unknown): Promise<string | null> {
  await gate();
  if (typeof id !== "string" || !isUuid(id)) return "Not removed.";
  const db = await authClient();
  const { data: was } = await db
    .from("music_artists")
    .select("image_path")
    .eq("id", id)
    .maybeSingle();
  const { error } = await db.rpc("remove_music_artist", { p_id: id });
  if (error) return said(error);
  await discard(was?.image_path);
  refresh();
  return null;
}

/* Genres */

export async function addGenre(name: unknown): Promise<{ href: string } | { error: string }> {
  await gate();
  const n = words(name, 60, "The genre's name.");
  if (typeof n !== "string") return n;
  const made = await save("save_music_genre", null, { name: n, slug: slug(n) || "genre" });
  return "error" in made ? made : { href: genreSheet(made.id) };
}

export async function setGenre(id: unknown, value: unknown): Promise<string | null> {
  await gate();
  if (typeof id !== "string" || !isUuid(id)) return NOT_SAVED_SHORT;
  const n = words(value, 60, "The genre's name.");
  if (typeof n !== "string") return n.error;
  const saved = await save("save_music_genre", id, { name: n });
  return "error" in saved ? saved.error : null;
}

/** A genre removed; its tracks keep on with none. */
export async function removeGenre(id: unknown): Promise<string | null> {
  await gate();
  if (typeof id !== "string" || !isUuid(id)) return "Not removed.";
  const { error } = await (await authClient()).rpc("remove_music_genre", { p_id: id });
  if (error) return said(error);
  refresh();
  return null;
}

/* Order */

/** The whole order of the artists or of the genres, as the boards drag it. */
export async function reorderMusic(
  kind: "artists" | "genres",
  ids: unknown,
): Promise<string | null> {
  await gate();
  if (
    (kind !== "artists" && kind !== "genres") ||
    !Array.isArray(ids) ||
    !ids.every((id) => isUuid(id))
  )
    return NOT_SAVED_SHORT;
  const { error } = await (await authClient()).rpc("reorder_music", { p_kind: kind, p_ids: ids });
  if (error)
    return error.message.includes("every one")
      ? "One was added or removed since. Reload and try again."
      : said(error);
  refresh();
  return null;
}
