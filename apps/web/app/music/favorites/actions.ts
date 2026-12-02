"use server";

import { isUuid } from "@ws/db";
import { type Track, tracks } from "../../../lib/music/catalog";

/** The most a guest's favorites are read at once: far more than anyone keeps. */
const MOST = 500;

/**
 * A guest's favorite tracks, kept in their browser, read as published tracks in the order given;
 * an id that is no published track is left out.
 */
export async function guestFavoriteTracks(ids: string[]): Promise<Track[]> {
  const wanted = ids.filter((id) => typeof id === "string" && isUuid(id)).slice(0, MOST);
  return wanted.length ? tracks({ ids: wanted }) : [];
}
