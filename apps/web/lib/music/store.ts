import { leftTooLong } from "../audio-focus";
import { browserAuth } from "../auth/client";
import { localStore } from "../storage";
import type { Playable } from ".";

/*
 * What the player keeps between visits, for the provider that plays: its place and its volume in
 * this browser, and the favorites, a guest's in this browser and an account's in
 * `music_favorites`. A private window keeps nothing; the player then holds for the visit.
 */

/** Where the player keeps its place between visits: a convenience of this browser alone. */
const KEPT = "ws.music.place";
const KEPT_VOLUME = "ws.music.volume";
/** A guest's favorite tracks, by id, the newest first, until they sign in and the account takes them. */
const KEPT_FAVORITES = "ws.music.favorites";

export type Repeat = "off" | "all" | "one";

export type Kept = {
  queue: Playable[];
  base: Playable[];
  at: number;
  time: number;
  shuffle: boolean;
  repeat: Repeat;
  /** When anything last played, in milliseconds since the epoch; none in a place kept before it was. */
  playedAt?: number;
};

export const keepPlace = (k: Kept) => {
  localStore.writeJson(KEPT, k);
};
/** The place the last visit left, or none where it was left too long ago to bring back. */
export const keptPlace = (): Kept | null =>
  localStore.read(KEPT, (raw) => {
    const k = raw ? (JSON.parse(raw) as Kept) : null;
    return k && !leftTooLong(k.playedAt) ? k : null;
  });
export const forgetPlace = () => {
  localStore.remove(KEPT);
};

export const keptSlug = (k: Kept | null) => k?.queue?.[k.at]?.slug ?? null;

/** The track the last visit left in the player, by its slug: a return finds it where it was. */
export const keptTrack = () => keptSlug(keptPlace());

/** How loud the last visit left the player, 0 to 1; full where nothing sound is kept. */
export const keptVolume = (): number =>
  localStore.read(KEPT_VOLUME, (raw) => {
    const v = Number(raw);
    return raw !== null && v >= 0 && v <= 1 ? v : 1;
  });
export const keepVolume = (volume: number) => {
  localStore.write(KEPT_VOLUME, String(volume));
};

export const guestFavorites = (): string[] =>
  localStore.read(KEPT_FAVORITES, (raw) => {
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((id): id is string => typeof id === "string") : [];
  });
export const keepGuestFavorites = (ids: readonly string[]) => {
  if (ids.length) localStore.writeJson(KEPT_FAVORITES, ids);
  else localStore.remove(KEPT_FAVORITES);
};

/**
 * A guest's favorites sent up to the account, the oldest first, so the newest stays newest. One
 * the account could not take is kept here to send again, unless its track is gone; those are
 * answered, the newest first.
 */
export async function sendGuestFavorites(): Promise<string[]> {
  const db = browserAuth();
  const unsent: string[] = [];
  for (const id of guestFavorites().reverse()) {
    const { error } = await db.rpc("set_music_favorite", { p_track: id, p_on: true });
    if (error && error.code !== "P0002") unsent.unshift(id);
  }
  keepGuestFavorites(unsent);
  return unsent;
}

/** The account's favorite tracks by id, the newest first; null where the read failed. */
export async function accountFavorites(): Promise<string[] | null> {
  const { data, error } = await browserAuth()
    .from("music_favorites")
    .select("track_id")
    .order("created_at", { ascending: false });
  if (error) return null;
  return (data ?? []).map((f) => f.track_id);
}

/** Keeps a track as the account's favorite, or no longer; false where it was not written. */
export function setAccountFavorite(id: string, on: boolean): Promise<boolean> {
  return Promise.resolve(browserAuth().rpc("set_music_favorite", { p_track: id, p_on: on })).then(
    ({ error }) => !error,
    () => false,
  );
}
