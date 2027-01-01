import "server-only";

import { supabaseEnv } from "../../../../lib/auth/env";
import { authClient } from "../../../../lib/auth/server";
import { musicUrl } from "../../../../lib/music";
import { isLive, isStalled, type Job, standingOf } from "./music";

/** The music as a contributor reads it: every track, live or not. */

type Credited = {
  position: number;
  artist: { id: string; slug: string; name: string; image_path: string | null } | null;
};

/** A track's artists, in its order. */
const inOrder = (credits: Credited[]) =>
  [...credits].sort((a, b) => a.position - b.position).flatMap((c) => (c.artist ? [c.artist] : []));

const address = (path: string | null | undefined) =>
  path ? musicUrl(supabaseEnv().url, path) : null;

/** Whether what is waiting has stood so long, with nothing running, that the service may be off. */
async function stalled(db: Awaited<ReturnType<typeof authClient>>, jobs: Job[]) {
  if (!jobs.some(isLive)) return false;
  const { count } = await db
    .from("music_jobs")
    .select("id", { count: "exact", head: true })
    .eq("status", "running");
  // A count that failed blames nothing.
  return isStalled(jobs, count ?? 1, Date.now());
}

const CREDITS =
  "credits:music_track_artists(position, artist:music_artists(id, slug, name, image_path))";
const LINE =
  `id, code, slug, title, duration, published, audio_path, cover_path, rights, rights_note, created_at, released, genre:music_genres(id, name), ${CREDITS}, jobs:music_jobs(status, created_at)` as const;

/** Every track with what its row or its tile shows, the latest out first, or one set of them. */
export async function trackLines(only: { artist?: string; genre?: string } = {}) {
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
  const { data, error } = await q
    .eq("jobs.kind", "cover")
    .order("released", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map((t) => {
    const artists = inOrder(t.credits);
    return {
      id: t.id,
      code: t.code,
      title: t.title,
      live: t.published,
      created: t.created_at,
      cover: address(t.cover_path),
      artwork: address(t.cover_path ?? artists[0]?.image_path),
      slug: t.slug,
      artists: artists.map(({ slug, name }) => ({ slug, name })),
      under: t.genre?.name ?? null,
      src: address(t.audio_path),
      duration: t.duration,
      drawn: t.jobs.some(isLive),
      standing: standingOf({
        heard: t.audio_path !== null,
        artists: artists.length,
        rights: t.rights,
        note: t.rights_note,
      }),
    };
  });
}
export type TrackLine = Awaited<ReturnType<typeof trackLines>>[number];

export async function trackRecord(id: string) {
  const db = await authClient();
  const { data, error } = await db
    .from("music_tracks")
    .select(
      `*, ${CREDITS}, genre:music_genres(id, name), covers:music_covers(id, note, path, created_at), jobs:music_jobs(status, created_at)`,
    )
    .eq("id", id)
    .eq("jobs.kind", "cover")
    .order("created_at", { referencedTable: "music_covers", ascending: false })
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const artists = inOrder(data.credits);
  return {
    id: data.id,
    slug: data.slug,
    title: data.title,
    live: data.published,
    featured: data.featured,
    released: data.released,
    rights: data.rights,
    note: data.rights_note,
    lyrics: data.lyrics,
    duration: data.duration,
    src: address(data.audio_path),
    audio: data.audio_path,
    cover: data.cover_path,
    artwork: address(data.cover_path ?? artists[0]?.image_path),
    artists,
    genre: data.genre,
    covers: data.covers.map((c) => ({
      id: c.id,
      note: c.note,
      path: c.path,
      src: address(c.path) as string,
    })),
    drawing: data.jobs.some(isLive),
    stalled: await stalled(db, data.jobs),
  };
}
export type TrackRecord = NonNullable<Awaited<ReturnType<typeof trackRecord>>>;

/** The artists in their order, each with how many tracks they are credited on. */
export async function artistLines() {
  const { data, error } = await (await authClient())
    .from("music_artists")
    .select("id, code, slug, name, bio, image_path, music_track_artists(count)")
    .order("position")
    .order("name");
  if (error) throw error;
  return data.map(({ music_track_artists, image_path, ...a }) => ({
    ...a,
    picture: address(image_path),
    tracks: music_track_artists[0]?.count ?? 0,
  }));
}
export type ArtistLine = Awaited<ReturnType<typeof artistLines>>[number];

/** The genres in their order, each with how many tracks it holds. */
export async function genreLines() {
  const { data, error } = await (await authClient())
    .from("music_genres")
    .select("id, code, slug, name, music_tracks(count)")
    .order("position")
    .order("name");
  if (error) throw error;
  return data.map(({ music_tracks, ...g }) => ({ ...g, tracks: music_tracks[0]?.count ?? 0 }));
}
export type GenreLine = Awaited<ReturnType<typeof genreLines>>[number];
