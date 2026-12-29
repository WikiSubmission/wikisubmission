import type { WsClient } from "@ws/db";
import { importGuestList } from "../guest-import.ts";
import { readAll } from "../read-all.ts";

export const KEPT_FAVORITES = "ws.music.favorites";

export function parseFavorites(raw: string | null): string[] {
  const list: unknown = raw ? JSON.parse(raw) : [];
  return Array.isArray(list) ? list.filter((id): id is string => typeof id === "string") : [];
}

/** Send the oldest first so the newest stays newest. */
export function importFavorites(
  account: string,
  connect: () => Promise<((id: string) => Promise<boolean>) | null>,
): Promise<string[]> {
  return importGuestList(KEPT_FAVORITES, account, parseFavorites, async (items) => {
    const send = await connect();
    const tracks = [...new Set(items)];
    if (!send) return tracks;
    const unsent: string[] = [];
    for (const id of tracks.reverse()) {
      if (!(await send(id).catch(() => false))) unsent.unshift(id);
    }
    return unsent;
  });
}

/** A stable tie breaker keeps tracks saved together on the same side of each page boundary. */
export async function favoriteIds(db: WsClient, account?: string) {
  const rows = await readAll<{ track_id: string }>((from, to) => {
    const query = db.from("music_favorites").select("track_id");
    if (account) query.eq("user_id", account);
    return query.order("created_at", { ascending: false }).order("track_id").range(from, to);
  });
  return rows.map((row) => row.track_id);
}
