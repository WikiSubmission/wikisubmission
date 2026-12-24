import "server-only";

import { isUuid } from "@ws/db";
import { authClient } from "../../../../lib/auth/server";
import type { Shelf, StudioItem, TagKey, TeamFile } from "../../../../lib/studio";
import { shelves } from "../../../../lib/studio";
import { opened, unfolded } from "../../../../lib/studio/catalog";
import { MOST_TOGETHER } from "./filing";
import type { Filters } from "./links";

export interface ShelfOf {
  shelf: Shelf;
  items: StudioItem<TeamFile>[];
  count: number;
}
/** What the team has said of other files, offered for the next. */
export type Said = Record<TagKey | "credit" | "source" | "style", string[]> & {
  albums: { id: string; title: string }[];
};

/** A shelf beside the others, and one alone. */
const SOME = 12;
export const MANY = 60;

/**
 * The files the filters leave, the newest first: the newest of them all, then each shelf's first,
 * or one shelf's page.
 */
export async function studioHome(filters: Filters) {
  const db = await authClient();
  const read = (shelf: Shelf | null, from: number, most: number) =>
    db
      .rpc(
        "studio_fold",
        {
          p_states: filters.state ? [filters.state] : ["draft", "review"],
          ...(shelf ? { p_shelf: shelf } : {}),
          p_query: filters.q,
        },
        { count: "exact" },
      )
      .order("newest", { ascending: false })
      .order("id")
      .range(from, from + most - 1);
  const shown = filters.shelf ? [filters.shelf] : (Object.keys(shelves) as Shelf[]);
  const [any, recent, ...each] = await Promise.all([
    db.from("studio_assets").select("id", { count: "exact", head: true }),
    filters.shelf ? null : read(null, 0, SOME),
    ...shown.map((shelf) =>
      filters.shelf ? read(shelf, (filters.page - 1) * MANY, MANY) : read(shelf, 0, SOME),
    ),
  ]);
  // Past the last page there is nothing to show, which is no failure.
  for (const { error } of [any, ...(recent ? [recent] : []), ...each])
    if (error && error.code !== "PGRST103") throw error;
  // Read and signed once for the page: the newest stand on their shelves too.
  const items = await unfolded(
    db,
    [recent, ...each].flatMap((r) => r?.data ?? []),
    async (ids) => {
      const { data, error } = await db.from("studio_assets").select("*").in("id", ids);
      if (error) throw error;
      return opened(db, data);
    },
  );
  const held = (from: number, to: number) => items.slice(from, to).filter((i) => i !== null);
  let at = recent?.data?.length ?? 0;
  return {
    /** Whether Studio holds anything, whatever the filters. */
    any: !!any.count,
    recent: held(0, at),
    shelves: each.flatMap((r, i): ShelfOf[] => {
      const shelf = shown[i];
      const from = at;
      at += r.data?.length ?? 0;
      return shelf && r.count ? [{ shelf, items: held(from, at), count: r.count }] : [];
    }),
  };
}

/** One album's files, a style after another and each in its order, a page at a time. */
export async function studioAlbum(id: string, filters: Filters) {
  const db = await authClient();
  const from = (filters.page - 1) * MOST_TOGETHER;
  const [album, files] = await Promise.all([
    db.from("studio_albums").select("id,title").eq("id", id).maybeSingle(),
    db
      .from("studio_assets")
      .select("*", { count: "exact" })
      .eq("album", id)
      .in("state", filters.state ? [filters.state] : ["draft", "review"])
      .order("style")
      .order("place", { nullsFirst: false })
      .order("created_at")
      .order("id")
      .range(from, from + MOST_TOGETHER - 1),
  ]);
  if (album.error) throw album.error;
  if (files.error && files.error.code !== "PGRST103") throw files.error;
  return album.data
    ? { ...album.data, files: await opened(db, files.data ?? []), count: files.count ?? 0 }
    : null;
}

/** These files in the order asked for; what is gone is left out. */
export async function studioFiles(ids: readonly string[]): Promise<TeamFile[]> {
  const known = ids.filter(isUuid);
  if (!known.length) return [];
  const db = await authClient();
  const { data, error } = await db.from("studio_assets").select("*").in("id", known);
  if (error) throw error;
  const rows = new Map(data.map((a) => [a.id, a]));
  return opened(
    db,
    known.flatMap((id) => rows.get(id) ?? []),
  );
}

export async function studioSaid(): Promise<Said> {
  const db = await authClient();
  const [labels, credits, albums, styles] = await Promise.all([
    db.rpc("studio_tags"),
    db
      .from("studio_assets")
      .select("credit,source")
      .order("updated_at", { ascending: false })
      .limit(200),
    db
      .from("studio_albums")
      .select("id,title")
      .order("created_at", { ascending: false })
      .limit(200),
    db
      .from("studio_assets")
      .select("style")
      .neq("style", "")
      .order("updated_at", { ascending: false })
      .limit(1000),
  ]);
  const failed = labels.error ?? credits.error ?? albums.error ?? styles.error;
  if (failed) console.error("studio: what others say", failed);
  const of = (key: TagKey) =>
    (labels.data ?? []).filter((t) => t.category === key).map((t) => t.label);
  const last = (key: "credit" | "source") =>
    [...new Set((credits.data ?? []).map((a) => a[key]).filter((v) => v && v.length <= 60))].slice(
      0,
      6,
    );
  return {
    subjects: of("subjects"),
    themes: of("themes"),
    moods: of("moods"),
    uses: of("uses"),
    credit: last("credit"),
    source: last("source"),
    style: [...new Set((styles.data ?? []).map((a) => a.style))],
    albums: albums.data ?? [],
  };
}
