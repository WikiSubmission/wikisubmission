import "server-only";

import type { Row, WsClient } from "@ws/db";
import { supabaseEnv } from "../auth/env";
import { publicLibrary } from "../library";
import { type Credit, musicUrl, type Playable } from ".";
import { favoriteIds } from "./favorites";

/**
 * The published music, as a guest reads it: the pages under /music read it per request, so a
 * track published on the dashboard is heard on the next load.
 */

export type Genre = Pick<Row<"music_genres">, "id" | "slug" | "name">;

export interface Artist extends Credit {
  id: string;
  bio: string;
  picture: string | null;
}

export interface Track extends Playable {
  released: string | null;
  featured: boolean;
  genre: Genre | null;
}

const TRACK =
  "id, slug, title, released, featured, audio_path, cover_path, duration, lyrics, genre:music_genres(id, slug, name), credits:music_track_artists(position, artist:music_artists(id, slug, name, bio, image_path))";

type ArtistRow = Pick<Row<"music_artists">, "id" | "slug" | "name" | "bio" | "image_path">;

const artistOf = (backend: string, a: ArtistRow): Artist => ({
  id: a.id,
  slug: a.slug,
  name: a.name,
  bio: a.bio,
  picture: a.image_path ? musicUrl(backend, a.image_path) : null,
});

type TrackRow = Pick<
  Row<"music_tracks">,
  | "id"
  | "slug"
  | "title"
  | "released"
  | "featured"
  | "audio_path"
  | "cover_path"
  | "duration"
  | "lyrics"
> & {
  genre: Genre | null;
  credits: Array<{ position: number; artist: ArtistRow | null }>;
};

/** A track's artists in its order, as full records. */
const creditedOn = (backend: string, r: TrackRow): Artist[] =>
  [...r.credits]
    .sort((a, b) => a.position - b.position)
    .flatMap((c) => (c.artist ? [artistOf(backend, c.artist)] : []));

function trackOf(backend: string, r: TrackRow): Track {
  const by = creditedOn(backend, r);
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    artists: by.map(({ slug, name }) => ({ slug, name })),
    artwork: r.cover_path ? musicUrl(backend, r.cover_path) : (by[0]?.picture ?? null),
    src: musicUrl(backend, r.audio_path ?? ""),
    duration: r.duration ?? 0,
    lyrics: Boolean(r.lyrics),
    released: r.released,
    featured: r.featured,
    genre: r.genre,
  };
}

/**
 * The published tracks, the newest first (by release, then as added): all of them, or a genre's,
 * an artist's, the featured, or those named (in the order named).
 */
export async function tracks(
  only: { genre?: string; artist?: string; featured?: boolean; ids?: string[] } = {},
  db: WsClient = publicLibrary(),
): Promise<Track[]> {
  // Keep the list of UUIDs in each request within the gateway's URL limit.
  if (only.ids && !only.artist && only.ids.length > 100) {
    const result: Track[] = [];
    for (let i = 0; i < only.ids.length; i += 100) {
      result.push(...(await tracks({ ...only, ids: only.ids.slice(i, i + 100) }, db)));
    }
    return result;
  }
  let ids = only.ids;
  if (only.artist) {
    const { data, error } = await db
      .from("music_track_artists")
      .select("track_id")
      .eq("artist_id", only.artist);
    if (error) throw error;
    ids = data.map((c) => c.track_id);
  }
  if (ids && !ids.length) return [];
  let q = db.from("music_tracks").select(TRACK).eq("published", true);
  if (only.genre) q = q.eq("genre_id", only.genre);
  if (only.featured) q = q.eq("featured", true);
  if (ids) q = q.in("id", ids);
  const { data, error } = await q
    .order("released", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  const backend = supabaseEnv().url;
  const list = data.map((r) => trackOf(backend, r));
  if (!only.ids || only.artist) return list;
  const order = new Map(only.ids.map((id, i) => [id, i]));
  return list.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
}

/** The artists of a list of tracks, each once, in the order the contributors set, with pictures. */
export async function artistsIn(list: Track[]): Promise<Artist[]> {
  const slugs = [...new Set(list.flatMap((s) => s.artists.map((a) => a.slug)))];
  if (!slugs.length) return [];
  const { data, error } = await publicLibrary()
    .from("music_artists")
    .select("id, slug, name, bio, image_path")
    .in("slug", slugs)
    .order("position")
    .order("name");
  if (error) throw error;
  const backend = supabaseEnv().url;
  return data.map((a) => artistOf(backend, a));
}

/** The genres with a published track, in the order the contributors set. */
export async function genres(): Promise<Genre[]> {
  const { data, error } = await publicLibrary()
    .from("music_genres")
    .select("id, slug, name, music_tracks!inner(id)")
    .eq("music_tracks.published", true)
    .order("position")
    .order("name");
  if (error) throw error;
  return data.map(({ id, slug, name }) => ({ id, slug, name }));
}

export async function genre(slug: string): Promise<Genre | null> {
  const { data, error } = await publicLibrary()
    .from("music_genres")
    .select("id, slug, name")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function artist(slug: string): Promise<Artist | null> {
  const { data, error } = await publicLibrary()
    .from("music_artists")
    .select("id, slug, name, bio, image_path")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  return data ? artistOf(supabaseEnv().url, data) : null;
}

/**
 * A published track with its words, why it may be shared, and its artists in full, or null. An address
 * it had before it was renamed finds it too, and its `slug` says the one it has now.
 */
export async function track(slug: string) {
  // The database gives a guest what is live, and the unlisted track this address names.
  const named = () =>
    publicLibrary(slug).from("music_tracks").select(`${TRACK}, published, rights, rights_note`);
  const now = await named().eq("slug", slug).maybeSingle();
  if (now.error) throw now.error;
  const before =
    now.data || !/^[a-z0-9-]+$/u.test(slug)
      ? null
      : await named().contains("former_slugs", [slug]).limit(1).maybeSingle();
  if (before?.error) throw before.error;
  const data = now.data ?? before?.data;
  if (!data) return null;
  const backend = supabaseEnv().url;
  return {
    ...trackOf(backend, data),
    listed: data.published,
    by: creditedOn(backend, data),
    words: data.lyrics,
    rights: data.rights,
    rightsNote: data.rights_note,
  };
}

/** The signed-in listener's favorite tracks, the latest kept first, read as them. */
export async function favoriteTracks(db: WsClient): Promise<Track[]> {
  return tracks({ ids: await favoriteIds(db) }, db);
}
