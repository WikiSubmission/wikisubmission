import "server-only";

import type { GeometryKind, GeometryTone } from "@ws/ui";
import { supabaseEnv } from "../../../../lib/auth/env";
import { authClient } from "../../../../lib/auth/server";
import { musicUrl } from "../../../../lib/music";
import {
  isLive,
  isRunning,
  isStalled,
  type Job,
  monthOf,
  type Score,
  standingOf,
  wordsOf,
} from "./music";

/** The music as a contributor reads it: every track, live or not, and how the studio makes its own. */

export const TAKES_BUCKET = "music-takes";
/** How long a take's private address plays: a working day on one page. */
const PLAYS_FOR = 8 * 60 * 60;

type Credited = {
  position: number;
  artist: { id: string; name: string; image_path: string | null } | null;
};

/** A track's artists, in its order. */
const inOrder = (credits: Credited[]) =>
  [...credits].sort((a, b) => a.position - b.position).flatMap((c) => (c.artist ? [c.artist] : []));

const address = (path: string | null | undefined) =>
  path ? musicUrl(supabaseEnv().url, path) : null;

/** The line drawing a sound is known by; the database keeps to the kinds and tones there are. */
type Drawing = { kind: GeometryKind; tone: GeometryTone };
const drawingOf = (sound: { pattern: string; tone: string } | null | undefined) =>
  sound ? ({ kind: sound.pattern, tone: sound.tone } as Drawing) : undefined;

const CREDITS = "credits:music_track_artists(position, artist:music_artists(id, name, image_path))";
const LINE =
  `id, slug, title, duration, published, audio_path, cover_path, rights, rights_note, created_at, released, genre:music_genres(id, name), ${CREDITS}, piece:music_pieces(track_id, sound:music_sounds(id, name, pattern, tone), takes:music_takes!music_takes_track_id_fkey(let_go)), jobs:music_jobs(kind, status, created_at)` as const;

export async function studioMonth() {
  const { data, error } = await (await authClient()).rpc("music_studio_state");
  if (error) throw error;
  return monthOf(data);
}

/** Every track with what its row or its tile shows, the latest out first, or one set of them. */
export async function trackLines(only: { artist?: string; genre?: string; sound?: string } = {}) {
  const db = await authClient();
  let ids: string[] | null = null;
  if (only.artist || only.sound) {
    const { data, error } = only.artist
      ? await db.from("music_track_artists").select("track_id").eq("artist_id", only.artist)
      : await db
          .from("music_pieces")
          .select("track_id")
          .eq("sound_id", only.sound as string);
    if (error) throw error;
    ids = data.map((c) => c.track_id);
    if (!ids.length) return [];
  }
  let q = db.from("music_tracks").select(LINE);
  if (ids) q = q.in("id", ids);
  if (only.genre) q = q.eq("genre_id", only.genre);
  const [{ data, error }, month] = await Promise.all([
    q
      .order("released", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false }),
    studioMonth(),
  ]);
  if (error) throw error;
  return data.map((t) => {
    const artists = inOrder(t.credits);
    const jobs = t.jobs as Job[];
    return {
      id: t.id,
      title: t.title,
      live: t.published,
      created: t.created_at,
      artwork: address(t.cover_path ?? artists[0]?.image_path),
      drawing: drawingOf(t.piece?.sound),
      by: artists.map((a) => a.name),
      under: t.piece?.sound?.name ?? t.genre?.name ?? null,
      src: address(t.audio_path),
      duration: t.duration,
      making: jobs.some((j) => isRunning(j) && j.kind !== "cover"),
      drawn: jobs.some(isLive),
      standing: standingOf(
        {
          studio: t.piece !== null,
          heard: t.audio_path !== null,
          artists: artists.length,
          rights: t.rights,
          note: t.rights_note,
          takes: t.piece?.takes.filter((k) => !k.let_go).length ?? 0,
        },
        jobs,
        month,
      ),
    };
  });
}
export type TrackLine = Awaited<ReturnType<typeof trackLines>>[number];

export async function trackRecord(id: string) {
  const db = await authClient();
  const { data, error } = await db
    .from("music_tracks")
    .select(
      `*, ${CREDITS}, genre:music_genres(id, name, notes:music_genre_notes(words)), piece:music_pieces(*, sound:music_sounds(id, name, pattern, tone), takes:music_takes!music_takes_track_id_fkey(*)), covers:music_covers(id, note, path, created_at), jobs:music_jobs(id, kind, status, note, takes, section, detail, created_at, started_at, finished_at)`,
    )
    .eq("id", id)
    .order("created_at", { referencedTable: "music_covers", ascending: false })
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const kept = (data.piece?.takes ?? []).filter((t) => !t.let_go);
  const signed = kept.length
    ? await db.storage.from(TAKES_BUCKET).createSignedUrls(
        kept.map((t) => t.audio_path),
        PLAYS_FOR,
      )
    : { data: [], error: null };
  if (signed.error) console.error("music: the takes' addresses", signed.error);
  const src = new Map((signed.data ?? []).map((s) => [s.path, s.signedUrl]));
  const artists = inOrder(data.credits);
  const { piece } = data;
  const jobs = data.jobs as Array<
    Job & { id: string; note: string; takes: number; detail: string }
  >;
  const running = jobs.some(isLive)
    ? await db
        .from("music_jobs")
        .select("id", { count: "exact", head: true })
        .eq("status", "running")
    : null;
  const score = (piece?.score ?? null) as unknown as Score | null;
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
    cover: data.cover_path,
    artwork: address(data.cover_path ?? artists[0]?.image_path),
    artists,
    genre: data.genre ? { id: data.genre.id, name: data.genre.name } : null,
    covers: data.covers.map((c) => ({
      id: c.id,
      note: c.note,
      path: c.path,
      src: address(c.path) as string,
    })),
    jobs,
    // A count that failed blames nothing.
    stalled: isStalled(jobs, running?.count ?? 1, Date.now()),
    piece: piece
      ? {
          said: piece.said,
          sound: piece.sound
            ? {
                id: piece.sound.id,
                name: piece.sound.name,
                drawing: drawingOf(piece.sound) as Drawing,
              }
            : null,
          from: piece.passage_from,
          to: piece.passage_to,
          sung: piece.sung,
          // A genre that is never sung leaves nothing to choose.
          mayBeSung: data.genre?.notes?.words !== "none",
          words: wordsOf(score),
          // What a person gave to be sung, and how long they asked for.
          given: piece.words,
          seconds: piece.seconds,
          idea: score?.idea ?? null,
          take: piece.take_id,
          takes: kept
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
            .map((t) => {
              const parts = (t.score as unknown as Score).sections;
              return {
                id: t.id,
                note:
                  t.section !== null && parts[t.section]
                    ? [parts[t.section]?.name, t.note].filter(Boolean).join(": ")
                    : t.note,
                seconds: Number(t.seconds),
                peaks: t.peaks,
                parts: parts.map(({ name, seconds }) => ({ name, seconds })),
                // Without its own copy ElevenLabs cannot make one part again.
                mends: t.song_id !== null,
                words: wordsOf(t.score as unknown as Score),
                src: src.get(t.audio_path) ?? null,
              };
            }),
        }
      : null,
  };
}
export type TrackRecord = NonNullable<Awaited<ReturnType<typeof trackRecord>>>;
export type Piece = NonNullable<TrackRecord["piece"]>;
export type Take = Piece["takes"][number];

/** The artists in their order, each with how many tracks they are credited on. */
export async function artistLines() {
  const { data, error } = await (await authClient())
    .from("music_artists")
    .select("id, slug, name, bio, image_path, music_track_artists(count)")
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

/** The genres in their order, each with how many tracks it holds and how the studio writes in it. */
export async function genreLines() {
  const { data, error } = await (await authClient())
    .from("music_genres")
    .select(
      "id, slug, name, music_tracks(count), notes:music_genre_notes(instructions, words, passage, seconds)",
    )
    .order("position")
    .order("name");
  if (error) throw error;
  return data.map(({ music_tracks, ...g }) => ({ ...g, tracks: music_tracks[0]?.count ?? 0 }));
}
export type GenreLine = Awaited<ReturnType<typeof genreLines>>[number];

/** The sounds by name, for a track to be played in. */
export async function soundLines() {
  const { data, error } = await (await authClient())
    .from("music_sounds")
    .select("id, name, pattern, tone, jobs:music_jobs(status)")
    .order("name");
  if (error) throw error;
  return data.map((s) => ({
    id: s.id,
    name: s.name,
    drawing: drawingOf(s) as Drawing,
    drafting: s.jobs.some(isLive),
  }));
}
export type SoundLine = Awaited<ReturnType<typeof soundLines>>[number];

export async function soundRecord(id: string) {
  const { data, error } = await (await authClient())
    .from("music_sounds")
    .select("*, jobs:music_jobs(kind, status, detail, created_at)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const { jobs, ...sound } = data;
  return { ...sound, jobs: jobs as Job[], drawing: drawingOf(sound) as Drawing };
}
export type SoundRecord = NonNullable<Awaited<ReturnType<typeof soundRecord>>>;
