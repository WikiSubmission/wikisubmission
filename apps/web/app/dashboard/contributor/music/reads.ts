import "server-only";

import type { Row } from "@ws/db";
import { authClient } from "../../../../lib/auth/server";

/** The music as a contributor reads it: every track, published or not. */

type Credited = { position: number; artist: { id: string; name: string; slug: string } | null };

/** A track's artists, in its order. */
const inOrder = (credits: Credited[]) =>
  [...credits].sort((a, b) => a.position - b.position).flatMap((c) => (c.artist ? [c.artist] : []));

export type TrackLine = Pick<
  Row<"music_tracks">,
  | "id"
  | "slug"
  | "title"
  | "duration"
  | "published"
  | "featured"
  | "audio_path"
  | "released"
  | "cover_path"
  | "genre_id"
  | "rights"
  | "rights_note"
> & { artists: Array<{ id: string; name: string; slug: string }> };

const LINE =
  "id, slug, title, duration, published, featured, audio_path, released, cover_path, genre_id, rights, rights_note, credits:music_track_artists(position, artist:music_artists(id, name, slug))";

/** Every track, the latest added first, or one artist's or genre's. */
export async function trackLines(
  only: { artist?: string; genre?: string } = {},
): Promise<TrackLine[]> {
  const db = await authClient();
  let ids: string[] | null = null;
  if (only.artist) {
    const { data, error } = await db
      .from("music_track_artists")
      .select("track_id")
      .eq("artist_id", only.artist);
    if (error) throw error;
    ids = data.map((c) => c.track_id);
    if (!ids.length) return [];
  }
  let q = db.from("music_tracks").select(LINE);
  if (ids) q = q.in("id", ids);
  if (only.genre) q = q.eq("genre_id", only.genre);
  const { data, error } = await q.order("created_at", { ascending: false });
  if (error) throw error;
  return data.map(({ credits, ...s }) => ({ ...s, artists: inOrder(credits) }));
}

export async function trackRecord(id: string) {
  const { data, error } = await (await authClient())
    .from("music_tracks")
    .select("*, credits:music_track_artists(position, artist:music_artists(id, name, slug))")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const { credits, ...track } = data;
  return { ...track, artists: inOrder(credits) };
}

/** The artists in their order, each with how many tracks they are credited on. */
export async function artistLines() {
  const { data, error } = await (await authClient())
    .from("music_artists")
    .select("id, slug, name, image_path, position, music_track_artists(count)")
    .order("position")
    .order("name");
  if (error) throw error;
  return data.map(({ music_track_artists, ...a }) => ({
    ...a,
    tracks: music_track_artists[0]?.count ?? 0,
  }));
}

export async function artistRecord(id: string) {
  const { data, error } = await (await authClient())
    .from("music_artists")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** The genres in their order, each with how many tracks it holds. */
export async function genreLines() {
  const { data, error } = await (await authClient())
    .from("music_genres")
    .select("id, slug, name, position, music_tracks(count)")
    .order("position")
    .order("name");
  if (error) throw error;
  return data.map(({ music_tracks, ...g }) => ({ ...g, tracks: music_tracks[0]?.count ?? 0 }));
}

export async function genreRecord(id: string) {
  const { data, error } = await (await authClient())
    .from("music_genres")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}
