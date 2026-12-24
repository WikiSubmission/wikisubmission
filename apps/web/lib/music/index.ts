import { site } from "@ws/site";

/**
 * Music: tracks shared by the community, each by one artist or more and filed under at most one
 * genre, their files in the public `music` bucket (`tracks/<track>/<file>`: its recording and its
 * cover; an artist's picture at `artists/<artist>/<file>`). See docs/Features/music.md.
 */
export const MUSIC_BUCKET = "music";

/** The bucket's own limit, so a file past it is refused by name before it is sent. */
export const MUSIC_LARGEST = 50 * 1024 * 1024;

/** The recordings a track may be, by type, with the extension a file is named with. */
export const TRACK_TYPES: Readonly<Record<string, string>> = {
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
};

/** The pictures a cover or an artist may have. */
export const PICTURE_TYPES: Readonly<Record<string, string>> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** A recording's media type by its file's extension, for the players that read it from a link. */
export function audioType(src: string): string {
  const ext = src.split(".").pop()?.toLowerCase();
  return ext === "m4a" ? "audio/mp4" : ext === "aac" ? "audio/aac" : "audio/mpeg";
}

/** Where a file streams from: the bucket's public address, straight from Storage. */
export const musicUrl = (backend: string, path: string) =>
  `${backend}/storage/v1/object/public/${MUSIC_BUCKET}/${path}`;

/** Why WikiSubmission may share a track, as the dashboard offers it and a track's page says it. */
export const RIGHTS = [
  { value: "original", label: "The artist's own", said: "Shared by the artist." },
  { value: "permission", label: "Permission", said: "Shared with permission." },
  { value: "licensed", label: "License", said: "Shared under its license." },
  { value: "public_domain", label: "Public domain", said: "In the public domain." },
] as const;

export type Rights = (typeof RIGHTS)[number]["value"];

export const rightsOf = (value: string | null) => RIGHTS.find((r) => r.value === value);

/** A permission or a license names who gave it, or which, in the note. */
export const needsNote = (rights: string | null) =>
  rights === "permission" || rights === "licensed";

/** Music's pages: all of it, a genre, an artist, a track, and the listener's favorites. */
const MUSIC_PATH = site.music;
const TRACK_PATH = `${MUSIC_PATH}/track/`;
export const trackHref = (slug: string) => `${TRACK_PATH}${slug}`;
/** The track an address names, by its slug: Music opened on that track. */
export const trackIn = (pathname: string): string | null =>
  pathname.startsWith(TRACK_PATH) ? pathname.slice(TRACK_PATH.length).split("/")[0] || null : null;
export const artistHref = (slug: string) => `${MUSIC_PATH}/artist/${slug}`;
export const genreHref = (slug: string) => `${MUSIC_PATH}/${slug}`;
export const FAVORITES_HREF = `${MUSIC_PATH}/favorites`;
/** Every track, the newest first, as a list (`app/music/tracks`). */
export const TRACKS_HREF = `${MUSIC_PATH}/tracks`;

/** The link a track is shared by: its address, which opens Music on it in the player. */
export const trackLink = (origin: string, slug: string) => `${origin}${trackHref(slug)}`;

/** The address that saves a track's recording or its cover to the device, named after the track. */
export function saveHref(src: string, title: string): string {
  const url = new URL(src);
  const ending = url.pathname.match(/\.[a-z0-9]+$/iu)?.[0] ?? "";
  const name =
    title
      .replace(/[\\/:*?"<>|]+/gu, " ")
      .replace(/\s+/gu, " ")
      .trim() || "Track";
  url.searchParams.set("download", `${name}${ending}`);
  return url.href;
}

/** An artist as a track names them. */
export interface Credit {
  slug: string;
  name: string;
}

/** Who a track is by, as one line: "Yusuf", "Yusuf & Sami", "Yusuf, Sami & Zain". */
export function creditLine(artists: ReadonlyArray<Pick<Credit, "name">>): string {
  const names = artists.map((a) => a.name);
  if (names.length < 3) return names.join(" & ");
  return `${names.slice(0, -1).join(", ")} & ${names.at(-1)}`;
}

/** A track as the player holds it: what it plays and what it says it is. */
export interface Playable {
  id: string;
  slug: string;
  title: string;
  /** In the order the track names them; the first leads. */
  artists: Credit[];
  /** Its cover, or its first artist's picture, or null where the stand-in is drawn. */
  artwork: string | null;
  src: string;
  /** In seconds. */
  duration: number;
  /** Whether it has words to show beside it. */
  lyrics: boolean;
  /**
   * A Library recording rather than a track, by its work: it skips within itself rather than
   * between tracks, shows its transcript where a track shows its lyrics, and is no one's favorite.
   */
  work?: { id: string; slug: string; credit: string } | undefined;
  /**
   * A sound from Studio, by its file: it steps along its collection as a track does, but plays once
   * and in order whatever shuffle and repeat are set to, is shared by its page there, and is no one's
   * favorite. `by` is the line beneath its title.
   */
  file?: { id: string; code: string; by: string } | undefined;
  /** A video: its picture shows where a place asks for it (`MusicValue.host`). */
  video?: boolean | undefined;
}

/** What is said as a track is kept as a favorite, or no longer. */
export const favoriteSaid = (on: boolean) => (on ? "Added to favorites" : "Removed from favorites");

/** How far a recording's skips move, as Podcasts and the app skip. */
export const SKIP_SECONDS = 15;
/** What a recording's skips say they do, in the full player and the mini player alike. */
export const SKIP_BACK = `Back ${SKIP_SECONDS} seconds`;
export const SKIP_FORWARD = `Forward ${SKIP_SECONDS} seconds`;

/** Who or what a playing item is by, as one line: a track's artists, a recording's credit, a sound's collection. */
export const playableLine = (p: Playable) => p.work?.credit ?? p.file?.by ?? creditLine(p.artists);

/** How long a track counts as new after its release. */
const NEW_FOR_DAYS = 7;

/** Released in the last week, as its row marks it: today counts, a date still to come does not. */
export function isNew(released: string | null, now = Date.now()): boolean {
  if (!released) return false;
  const age = now - Date.parse(`${released}T00:00:00Z`);
  return age >= 0 && age < (NEW_FOR_DAYS + 1) * 86_400_000;
}

/** The mark beside a new track's title. */
export const NEW_LABEL = "NEW";
