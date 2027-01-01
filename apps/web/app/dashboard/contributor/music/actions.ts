"use server";

// Music's saves. The database checks the music's grant again on every one. Each answers null once it is kept, or the reason a person reads.

import { isUuid } from "@ws/db";
import { slug } from "@ws/db/contract";
import { revalidatePath } from "next/cache";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { authClient, requireViewer } from "../../../../lib/auth/server";
import { GONE, NOT_YOURS, type Refusal, refusalOf } from "../../../../lib/dashboard/refusals";
import { tabById, toolById } from "../../../../lib/dashboard/tools";
import { MUSIC_BUCKET, RIGHTS } from "../../../../lib/music";
import { dayIn } from "./music";

/** Where the recordings of an earlier studio are kept, private to the team. */
const TAKES_BUCKET = "music-takes";

type Why = string | null;
type Made<T> = T | { error: string };

/** The database's refusals, in the dashboard's words. */
const REFUSALS: ReadonlyArray<Refusal> = [
  ["once its file is in", "Add the recording first."],
  ["once its rights are said", "Say why it may be shared first."],
  ["named in the note", "Name who gave permission, or the license."],
  ["an artist with tracks stays", "Their tracks need another artist first."],
  ["a track is by someone", "Say who it is by first."],
  ["credited once", "That artist is credited already."],
  ["featured once it is published", "Make it live first."],
  ["unpublished before it is removed", "Take it down first."],
  ["the cover a track wears stays", "Choose another cover first."],
  NOT_YOURS,
  GONE,
];

/** What went wrong in the words a person reads, or null once it is kept and the section read again. */
function ended(error: { message: string } | null): Why {
  if (!error) {
    revalidatePath(tabById("music").href, "layout");
    return null;
  }
  const known = refusalOf(error, REFUSALS);
  if (!known) console.error("music:", error);
  return known ?? NOT_SAVED_SHORT;
}

const gate = () => requireViewer(toolById("music").minimum);
type Patch = Record<string, unknown>;

/** Words of at most `max` characters, trimmed, or what is wrong with them. */
function words(value: unknown, max: number, needed: string | null): string | { error: string } {
  if (typeof value !== "string") return { error: NOT_SAVED_SHORT };
  const v = value.trim();
  if (needed && !v) return { error: needed };
  if (v.length > max) return { error: `At most ${max.toLocaleString("en-US")} characters.` };
  return v;
}

async function save(
  fn: "save_music_track" | "save_music_artist" | "save_music_genre",
  id: string | null,
  patch: Patch,
): Promise<Made<{ id: string }>> {
  const { data, error } = await (await authClient()).rpc(fn, {
    // A new record has no id yet.
    p_id: id as string,
    p_patch: patch as never,
  });
  const failed = ended(error);
  return failed || !data ? { error: failed ?? NOT_SAVED_SHORT } : { id: data };
}
const saved = async (...args: Parameters<typeof save>): Promise<Why> => {
  const made = await save(...args);
  return "error" in made ? made.error : null;
};

/** Removes a file the bucket no longer needs; one left behind is only space. */
async function discard(bucket: string, paths: string[]) {
  if (!paths.length) return;
  const { error } = await (await authClient()).storage.from(bucket).remove(paths);
  if (error) console.error(`music: ${paths.join(", ")} not removed`, error);
}

/* A track begun */

/** The team's own name, which every new track starts with. */
const OURS = { name: "WikiSubmission", slug: "wikisubmission" };

async function ourselves(): Promise<Made<{ id: string }>> {
  const { data } = await (await authClient())
    .from("music_artists")
    .select("id")
    .eq("slug", OURS.slug)
    .maybeSingle();
  return data ?? save("save_music_artist", null, OURS);
}

/**
 * A track for a recording someone brings, named for its file and credited to us until another artist is
 * chosen; the browser then sends the file.
 */
export async function addTrack(title: unknown): Promise<Made<{ id: string }>> {
  await gate();
  const t = words(title, 200, "The track's title.");
  if (typeof t !== "string") return t;
  const by = await ourselves();
  if ("error" in by) return by;
  return save("save_music_track", null, { title: t, slug: slug(t) || "track", artists: [by.id] });
}

/* A track changed */

const TRACK_FACTS: Record<string, (value: string) => Patch | string> = {
  title: (v) => {
    const t = words(v, 200, "A track needs a title.");
    // Its address goes by its name, and the one it had still leads to it.
    return typeof t === "string" ? { title: t, slug: slug(t) || "track" } : t.error;
  },
  genre: (v) => (isUuid(v) ? { genre_id: v } : "Choose a genre."),
  released: (v) => {
    const day = dayIn(v);
    return day ? { released: day } : "A day such as May 1, 2024.";
  },
  rights: (v) =>
    RIGHTS.some((r) => r.value === v) ? { rights: v } : "Choose why it may be shared.",
  note: (v) => {
    const t = words(v, 1000, "Name who gave permission, or the license.");
    return typeof t === "string" ? { rights_note: t } : t.error;
  },
};

/** One fact of a track. */
export async function setTrack(id: string, fact: string, value: string): Promise<Why> {
  await gate();
  if (!isUuid(id) || typeof value !== "string" || !Object.hasOwn(TRACK_FACTS, fact))
    return NOT_SAVED_SHORT;
  const patch = TRACK_FACTS[fact]?.(value) ?? NOT_SAVED_SHORT;
  return typeof patch === "string" ? patch : saved("save_music_track", id, patch);
}

/** Who a track is by: artists already here, in order, or a new one by name in place of them. */
export async function setBy(id: string, by: string[] | { name: string }): Promise<Why> {
  await gate();
  if (!isUuid(id)) return NOT_SAVED_SHORT;
  if (Array.isArray(by))
    return by.length && by.every((a) => isUuid(a))
      ? saved("save_music_track", id, { artists: by })
      : NOT_SAVED_SHORT;
  const n = words(by.name, 120, "The artist's name.");
  if (typeof n !== "string") return n.error;
  // The same name said again is the same artist, not a second one.
  const { data: here } = await (await authClient())
    .from("music_artists")
    .select("id")
    .ilike("name", n.replace(/[\\%_]/gu, "\\$&"))
    .maybeSingle();
  const artist =
    here ?? (await save("save_music_artist", null, { name: n, slug: slug(n) || "artist" }));
  return "error" in artist ? artist.error : saved("save_music_track", id, { artists: [artist.id] });
}

/**
 * A track's recording, sent to the bucket from the browser: its place there and its length, read
 * from the file. The recording it replaces stays in the bucket, as media is kept; a file no track
 * names is a sweep's to remove.
 */
export async function setTrackFile(id: string, path: string, seconds: number): Promise<Why> {
  await gate();
  if (!isUuid(id) || !String(path).startsWith(`tracks/${id}/`) || !(seconds > 0))
    return NOT_SAVED_SHORT;
  return saved("save_music_track", id, {
    audio_path: path,
    duration: Math.max(1, Math.round(seconds)),
  });
}

/** A track's cover, one drawn for it or sent from the browser, or none. */
export async function setTrackCover(id: string, path: string): Promise<Why> {
  await gate();
  if (!isUuid(id) || (path !== "" && !String(path).startsWith(`tracks/${id}/`)))
    return NOT_SAVED_SHORT;
  return saved("save_music_track", id, { cover_path: path });
}

/** A cover drawn for a track that it does not wear, removed with its file. */
export async function removeCover(cover: string): Promise<Why> {
  await gate();
  if (!isUuid(cover)) return "Not removed.";
  const { data: path, error } = await (await authClient()).rpc("remove_music_cover", {
    p_cover: cover,
  });
  const failed = ended(error);
  if (!failed && path) await discard(MUSIC_BUCKET, [path]);
  return failed;
}

/** A track's lyrics, as listeners read them. */
export async function setTrackWords(id: string, typed: string): Promise<Why> {
  await gate();
  const lyrics = words(typed, 20000, null);
  if (!isUuid(id)) return NOT_SAVED_SHORT;
  return typeof lyrics === "string" ? saved("save_music_track", id, { lyrics }) : lyrics.error;
}

/** Whether a live track leads Music's Featured row. */
export async function setFeatured(id: string, next: boolean): Promise<Why> {
  await gate();
  if (!isUuid(id)) return NOT_SAVED_SHORT;
  return saved("save_music_track", id, { featured: next === true });
}

const today = () => new Date().toISOString().slice(0, 10);

/** A track made live, out today where it has no day. */
export async function makeLive(id: string): Promise<Why> {
  await gate();
  if (!isUuid(id)) return NOT_SAVED_SHORT;
  const { data: track } = await (await authClient())
    .from("music_tracks")
    .select("released")
    .eq("id", id)
    .maybeSingle();
  if (!track) return "Gone since the page was drawn.";
  return saved("save_music_track", id, {
    published: true,
    ...(track.released ? {} : { released: today() }),
  });
}

/** A track no longer heard, or heard again, back among the featured where it stood there. */
export async function setHeard(id: string, next: boolean, featured = false): Promise<Why> {
  await gate();
  if (!isUuid(id)) return NOT_SAVED_SHORT;
  return saved("save_music_track", id, {
    published: next === true,
    ...(next === true && featured === true ? { featured: true } : {}),
  });
}

/**
 * A track removed, with any recordings an earlier studio made of it. The database removes only a track listeners do not hear, so a
 * live one is taken down first, in the same step: the person confirmed removing it. Its recording
 * and covers stay in the bucket, as media is kept.
 */
export async function removeTrack(id: string): Promise<Why> {
  await gate();
  if (!isUuid(id)) return "Not removed.";
  const db = await authClient();
  const [{ data: track }, { data: takes }] = await Promise.all([
    db.from("music_tracks").select("published").eq("id", id).maybeSingle(),
    db.from("music_takes").select("audio_path").eq("track_id", id),
  ]);
  if (track?.published) {
    const failed = await saved("save_music_track", id, { published: false });
    if (failed) return failed;
  }
  const { error } = await db.rpc("remove_music_track", { p_id: id });
  const failed = ended(error);
  if (!failed)
    await discard(
      TAKES_BUCKET,
      (takes ?? []).map((t) => t.audio_path),
    );
  return failed;
}

/** A cover drawn for a track, as the note describes it. */
export async function drawCover(track: string, asked: string): Promise<Why> {
  await gate();
  const note = words(asked, 2000, null);
  if (!isUuid(track)) return NOT_SAVED_SHORT;
  if (typeof note !== "string") return note.error;
  const { error } = await (await authClient()).rpc("request_music_job", {
    p_track: track,
    p_kind: "cover",
    p_note: note,
  });
  return ended(error);
}

/* Artists and genres */

/** A new artist or genre by its name. */
export async function addNamed(
  kind: "artist" | "genre",
  name: string,
): Promise<Made<{ id: string }>> {
  await gate();
  const n = words(name, kind === "artist" ? 120 : 60, "Say its name.");
  if (typeof n !== "string") return n;
  return save(kind === "artist" ? "save_music_artist" : "save_music_genre", null, {
    name: n,
    slug: slug(n) || kind,
  });
}

/** An artist's name, or the few words about them. */
export async function setArtist(id: string, fact: "name" | "bio", value: string): Promise<Why> {
  await gate();
  const v =
    fact === "name" ? words(value, 120, "An artist needs a name.") : words(value, 2000, null);
  if (!isUuid(id) || (fact !== "name" && fact !== "bio")) return NOT_SAVED_SHORT;
  return typeof v === "string" ? saved("save_music_artist", id, { [fact]: v }) : v.error;
}

/** An artist's picture, sent from the browser; the one it replaces is removed. */
export async function setArtistPicture(id: string, path: string): Promise<Why> {
  await gate();
  if (!isUuid(id) || !String(path).startsWith(`artists/${id}/`)) return NOT_SAVED_SHORT;
  const { data: was } = await (await authClient())
    .from("music_artists")
    .select("image_path")
    .eq("id", id)
    .maybeSingle();
  const failed = await saved("save_music_artist", id, { image_path: path });
  if (!failed && was?.image_path && was.image_path !== path)
    await discard(MUSIC_BUCKET, [was.image_path]);
  return failed;
}

/** An artist removed, once no track is theirs, and their picture with them. */
export async function removeArtist(id: string): Promise<Why> {
  await gate();
  if (!isUuid(id)) return "Not removed.";
  const db = await authClient();
  const { data: was } = await db
    .from("music_artists")
    .select("image_path")
    .eq("id", id)
    .maybeSingle();
  const { error } = await db.rpc("remove_music_artist", { p_id: id });
  const failed = ended(error);
  if (!failed && was?.image_path) await discard(MUSIC_BUCKET, [was.image_path]);
  return failed;
}

/** A genre's name. */
export async function setGenre(id: string, value: string): Promise<Why> {
  await gate();
  const n = words(value, 60, "A genre needs a name.");
  if (!isUuid(id)) return NOT_SAVED_SHORT;
  return typeof n === "string" ? saved("save_music_genre", id, { name: n }) : n.error;
}

/** A genre removed; its tracks keep on with none. */
export async function removeGenre(id: string): Promise<Why> {
  await gate();
  if (!isUuid(id)) return "Not removed.";
  const { error } = await (await authClient()).rpc("remove_music_genre", { p_id: id });
  return ended(error);
}

/** The whole order of the artists or of the genres, as listeners browse them. */
export async function reorder(kind: "artists" | "genres", ids: string[]): Promise<Why> {
  await gate();
  if (
    (kind !== "artists" && kind !== "genres") ||
    !Array.isArray(ids) ||
    !ids.every((i) => isUuid(i))
  )
    return NOT_SAVED_SHORT;
  const { error } = await (await authClient()).rpc("reorder_music", { p_kind: kind, p_ids: ids });
  return error?.message.includes("every one")
    ? "One was added or removed since. Reload and try again."
    : ended(error);
}
