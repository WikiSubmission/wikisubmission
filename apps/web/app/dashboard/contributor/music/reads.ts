import "server-only";

import { changedParts, isAgain, isVoice, playedAlike } from "@ws/db/contract";
import type { GeometryKind, GeometryTone } from "@ws/ui";
import { supabaseEnv } from "../../../../lib/auth/env";
import { authClient } from "../../../../lib/auth/server";
import { musicUrl } from "../../../../lib/music";
import {
  isAsWritten,
  isLive,
  isStalled,
  type Job,
  monthOf,
  namedSamples,
  type Score,
  type Section,
  sameMusic,
  soundName,
  standingOf,
  sungAlike,
  TAKES_BUCKET,
  wordsOf,
} from "./music";

/** The music as a contributor reads it: every track, live or not, and how the studio makes its own. */

/** How long a take's private address plays: a working day on one page. */
const PLAYS_FOR = 8 * 60 * 60;

type Credited = {
  position: number;
  artist: { id: string; slug: string; name: string; image_path: string | null } | null;
};

/** A track's artists, in its order. */
const inOrder = (credits: Credited[]) =>
  [...credits].sort((a, b) => a.position - b.position).flatMap((c) => (c.artist ? [c.artist] : []));

const address = (path: string | null | undefined) =>
  path ? musicUrl(supabaseEnv().url, path) : null;

/** The line drawing a sound is known by; the database keeps to the kinds and tones there are. */
export type Drawing = { kind: GeometryKind; tone: GeometryTone };
const drawingOf = (sound: { pattern: string; tone: string } | null | undefined) =>
  sound ? ({ kind: sound.pattern, tone: sound.tone } as Drawing) : undefined;

/** Private addresses of recordings and of the pictures of who a sound follows, by path; what could not be signed is not there. */
async function played(
  db: Awaited<ReturnType<typeof authClient>>,
  paths: string[],
): Promise<Map<string | null, string>> {
  if (!paths.length) return new Map();
  const { data, error } = await db.storage.from(TAKES_BUCKET).createSignedUrls(paths, PLAYS_FOR);
  if (error) console.error("music: the recordings' addresses", error);
  return new Map((data ?? []).flatMap((s) => (s.signedUrl ? [[s.path, s.signedUrl]] : [])));
}

/** Whether what is waiting has stood so long, with nothing running, that the studio may be off. */
export async function stalled(db: Awaited<ReturnType<typeof authClient>>, jobs: Job[]) {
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
  `id, code, slug, title, duration, published, audio_path, cover_path, rights, rights_note, created_at, released, genre:music_genres(id, name), ${CREDITS}, piece:music_pieces(track_id, idea:score->>idea, sound:music_sounds(id, artist, work, pattern, tone), takes:music_takes!music_takes_track_id_fkey(let_go)), jobs:music_jobs(kind, status, created_at)` as const;

export async function studioMonth() {
  const { data, error } = await (await authClient()).rpc("music_studio_state");
  if (error) throw error;
  return monthOf(data);
}

/** Every track with what its row or its tile shows, the latest out first, or one set of them. */
export async function trackLines(
  only: { artist?: string; genre?: string; sounds?: string[] } = {},
) {
  const db = await authClient();
  let ids: string[] | null = null;
  if (only.artist || only.sounds) {
    const { data, error } = only.artist
      ? await db.from("music_track_artists").select("track_id").eq("artist_id", only.artist)
      : await db
          .from("music_pieces")
          .select("track_id")
          .in("sound_id", only.sounds ?? []);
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
      code: t.code,
      title: t.title,
      live: t.published,
      created: t.created_at,
      cover: address(t.cover_path),
      artwork: address(t.cover_path ?? artists[0]?.image_path),
      drawing: drawingOf(t.piece?.sound),
      sound: t.piece?.sound?.id ?? null,
      slug: t.slug,
      artists: artists.map(({ slug, name }) => ({ slug, name })),
      under: t.piece?.sound ? soundName(t.piece.sound) : (t.genre?.name ?? null),
      src: address(t.audio_path),
      duration: t.duration,
      drawn: jobs.some(isLive),
      standing: standingOf(
        {
          studio: t.piece !== null,
          heard: t.audio_path !== null,
          artists: artists.length,
          rights: t.rights,
          note: t.rights_note,
          takes: t.piece?.takes.filter((k) => !k.let_go).length ?? 0,
          draft: !!t.piece?.idea && !t.piece.takes.some((k) => !k.let_go),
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
      `*, ${CREDITS}, genre:music_genres(id, name), piece:music_pieces(*, sound:music_sounds(id, artist, work, pattern, tone), takes:music_takes!music_takes_track_id_fkey(*)), covers:music_covers(id, note, path, created_at), jobs:music_jobs(id, kind, status, note, takes, take_id, detail, created_at, started_at, finished_at)`,
    )
    .eq("id", id)
    .order("created_at", { referencedTable: "music_covers", ascending: false })
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const kept = (data.piece?.takes ?? []).filter((t) => !t.let_go);
  const src = await played(
    db,
    kept.map((t) => t.audio_path),
  );
  const artists = inOrder(data.credits);
  const { piece } = data;
  const jobs = data.jobs as Array<
    Job & { id: string; note: string; takes: number; take_id: string | null; detail: string }
  >;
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
    genre: data.genre,
    covers: data.covers.map((c) => ({
      id: c.id,
      note: c.note,
      path: c.path,
      src: address(c.path) as string,
    })),
    jobs,
    stalled: await stalled(db, jobs),
    piece: piece
      ? {
          said: piece.said,
          sound: piece.sound
            ? {
                id: piece.sound.id,
                name: soundName(piece.sound),
                drawing: drawingOf(piece.sound) as Drawing,
              }
            : null,
          from: piece.passage_from,
          to: piece.passage_to,
          sung: piece.sung,
          // Once there is a score it says who sings.
          voice: score ? (score.voice ?? null) : isVoice(piece.voice) ? piece.voice : null,
          words: wordsOf(score),
          // What a person gave to be sung, and how long they asked for.
          given: piece.words,
          // Written or changed since the takes there are, so it waits to be read.
          draft:
            score &&
            !jobs.some((j) => isLive(j) && j.kind !== "cover") &&
            !(
              kept.length > 0 &&
              piece.takes.some((t) => sameMusic(t.score as unknown as Score, score))
            )
              ? score
              : null,
          seconds: piece.seconds,
          idea: score?.idea ?? null,
          take: piece.take_id,
          takes: kept
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
            .map((t) => {
              const parts = (t.score as unknown as Score).sections;
              const pair = (i: number) => [parts[i], score?.sections[i]] as [Section, Section];
              const changes =
                score && t.song_id ? changedParts(t.score as unknown as Score, score) : null;
              return {
                id: t.id,
                seconds: Number(t.seconds),
                peaks: t.peaks,
                // The whole of what it was played from, to be read at once.
                score: t.score as unknown as Score,
                parts: parts.map(({ name, seconds, sound, words }) => ({
                  name,
                  seconds,
                  sound,
                  words,
                })),
                // The parts to be made again for it to be as the score stands, where the rest may be
                // kept: ElevenLabs holds a copy, and it is still the same piece.
                changes,
                // Whether a part of it can be recorded again alone.
                keeps: !!t.song_id,
                // Those of them whose music or length is another, or that are asked for again as they are.
                replayed: (changes ?? []).filter((i) => {
                  const [was, is] = pair(i);
                  return was.seconds !== is.seconds || !playedAlike(was, is) || isAgain(was, is);
                }),
                // Of those, the ones told to play something else, and the ones of another length.
                redirected: (changes ?? []).filter((i) => !playedAlike(...pair(i))),
                retimed: (changes ?? []).filter((i) => {
                  const [was, is] = pair(i);
                  return was.seconds !== is.seconds;
                }),
                // And those that sing other words, or are sung again.
                reworded: (changes ?? []).filter((i) => {
                  const [was, is] = pair(i);
                  return (
                    !sungAlike(was.words.join("\n"), is.words.join("\n")) ||
                    (is.words.length > 0 && isAgain(was, is))
                  );
                }),
                // And those only asked for again, with nothing in them changed.
                asWritten: (changes ?? []).filter((i) => isAsWritten(...pair(i))),
                voice: (t.score as unknown as Score).voice ?? null,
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

/**
 * The sounds by artist and then by work, for a track to be played in, each heard by the newest sample
 * it kept, or its latest.
 */
export async function soundLines() {
  const db = await authClient();
  const { data, error } = await db
    .from("music_sounds")
    .select(
      "id, code, artist, work, pattern, tone, picture_path, jobs:music_jobs(status), samples:music_samples(id, audio_path, kept, let_go)",
    )
    .order("artist")
    .order("work")
    .order("created_at", { referencedTable: "music_samples", ascending: false });
  if (error) throw error;
  const heard = data.map(({ samples }) => {
    const standing = samples.filter((k) => !k.let_go);
    return standing.find((k) => k.kept) ?? standing[0];
  });
  const src = await played(db, [
    ...heard.flatMap((k) => k?.audio_path ?? []),
    ...new Set(data.flatMap((s) => s.picture_path ?? [])),
  ]);
  return data.map((s, i) => {
    const sample = heard[i];
    const from = sample && src.get(sample.audio_path);
    return {
      id: s.id,
      code: s.code,
      artist: s.artist,
      work: s.work,
      drawing: drawingOf(s) as Drawing,
      picture: src.get(s.picture_path) ?? null,
      drafting: s.jobs.some(isLive),
      preview: from ? { id: sample.id, src: from } : null,
    };
  });
}
export type SoundLine = Awaited<ReturnType<typeof soundLines>>[number];

/** Every sound of the artist one of them follows, itself among them, so a page goes between them at once. */
export async function soundRecords(id: string) {
  const db = await authClient();
  const { data: one, error: missing } = await db
    .from("music_sounds")
    .select("artist")
    .eq("id", id)
    .maybeSingle();
  if (missing) throw missing;
  if (!one) return [];
  const { data, error } = await db
    .from("music_sounds")
    .select(
      "*, jobs:music_jobs(id, kind, status, note, detail, created_at, started_at, finished_at), samples:music_samples(id, added, note, audio_path, song_id, seconds, peaks, kept, let_go)",
    )
    .eq("artist", one.artist)
    .order("work")
    .order("created_at", { referencedTable: "music_samples", ascending: false });
  if (error) throw error;
  const sounds = data.map(({ samples, ...sound }) => ({
    ...sound,
    jobs: sound.jobs as Array<Job & { id: string; note: string }>,
    samples: namedSamples(samples).filter((s) => !s.let_go),
  }));
  const paths = sounds.flatMap((s) => [s.picture_path ?? [], s.samples.map((k) => k.audio_path)]);
  const [src, waits] = await Promise.all([
    played(db, [...new Set(paths.flat())]),
    Promise.all(sounds.map((s) => stalled(db, s.jobs))),
  ]);
  return sounds.map((sound, i) => ({
    ...sound,
    stalled: waits[i] ?? false,
    drawing: drawingOf(sound) as Drawing,
    picture: src.get(sound.picture_path) ?? null,
    samples: sound.samples.map((s) => ({
      id: s.id,
      name: s.name,
      added: s.added,
      note: s.note,
      seconds: Number(s.seconds),
      peaks: s.peaks,
      kept: s.kept,
      // Without its own copy ElevenLabs can hold nothing to it.
      keeps: s.song_id !== null,
      src: src.get(s.audio_path) ?? null,
    })),
  }));
}
export type SoundRecord = Awaited<ReturnType<typeof soundRecords>>[number];
