import "server-only";

import { isUuid, namedBy, type Returns } from "@ws/db";
import { authClient } from "../../../../lib/auth/server";
import { collaboratorsOf } from "../../../../lib/collaborators/read";
import type { Shelf, State, StudioAlbum, TagKey, TeamFile } from "../../../../lib/studio";
import { isShelf } from "../../../../lib/studio";
import {
  byId,
  inCollection,
  inFeaturedOrder,
  opened,
  shelfOrder,
} from "../../../../lib/studio/catalog";
import { type FeaturedAt, gapsOf, MOST_TOGETHER } from "./filing";
import { type Filters, filtersOf } from "./links";

/** A collection as the team sees it: who keeps it, and what the viewer may do there. */
export interface Collection {
  id: string;
  code: string;
  title: string;
  shelf: Shelf;
  /** Who may add to it: every Studio contributor (`open`), those invited (`invite_only`), or its keeper alone. */
  open: boolean;
  invite_only: boolean;
  /** Whether the viewer is one invited. */
  invited: boolean;
  /** Whether its public page and card carry the AI label. */
  ai_label: boolean;
  credit: string;
  source: string;
  rights: string;
  terms: string;
  /** The name of whoever keeps it, or nothing once their account is gone. */
  keeper: string;
  mine: boolean;
  /** Whether the viewer may change it and every file in it, and whether they may add to it. */
  keeps: boolean;
  adds: boolean;
}
export type Shown = Collection & Omit<StudioAlbum<TeamFile>, "language" | "picture">;

/** Several files, and those of them the viewer may change. */
export interface Files {
  files: TeamFile[];
  yours: string[];
  count: number;
}
/** What the team has said of other files, offered for the next. */
export type Said = Record<TagKey | "credit" | "source" | "style", string[]> & {
  collections: Collection[];
};

/** How many a shelf shows beside the others, and on a page of its own. */
const SOME = 12;
export const MANY = 60;
/** The most collections one page reads. */
const ALL = 500;

type Db = Awaited<ReturnType<typeof authClient>>;

const standing = (filters: Pick<Filters, "state">) =>
  filters.state ? [filters.state] : ["draft", "review"];
const collectionsOf = (db: Db, filters: Pick<Filters, "state" | "q" | "shelf">) =>
  db
    .rpc(
      "studio_collections",
      {
        p_states: standing(filters),
        p_query: filters.q,
        ...(filters.shelf ? { p_shelf: filters.shelf } : {}),
      },
      { count: "exact" },
    )
    .order("newest", { ascending: false })
    .order("id");
/** The files that match. A recitation's suras are looked for in their collection, which has them all. */
const inTurn = (db: Db, filters: Filters) =>
  db
    .rpc(
      "studio_files",
      {
        p_states: standing(filters),
        p_query: filters.q,
        ...(filters.shelf ? { p_shelf: filters.shelf } : {}),
      },
      { count: "exact" },
    )
    .is("recited", false)
    .order("turn")
    .order("created_at", { ascending: false })
    .order("id");
/** Marks a recitation's suras: whether each is in Studio is the recitation's to say. */
async function recited(db: Db, files: TeamFile[]): Promise<TeamFile[]> {
  if (!files.length) return files;
  const { data, error } = await db
    .from("quran_reciter_assets")
    .select("asset,reciter")
    .in(
      "asset",
      files.map((f) => f.id),
    );
  if (error) throw error;
  const of = new Map(data.map((s) => [s.asset, s.reciter]));
  return files.map((f) => {
    const recitation = of.get(f.id);
    return recitation ? { ...f, recitation } : f;
  });
}
const teamRows = (db: Db) => async (ids: string[]) => {
  const { data, error } = await db.from("studio_assets").select("*").in("id", ids);
  if (error) throw error;
  return recited(db, await opened(db, data));
};
/** Past the last page there is nothing to show, which is no failure. */
function failing(...read: Array<{ error: { code?: string } | null } | null>) {
  for (const r of read) if (r?.error && r.error.code !== "PGRST103") throw r.error;
}

type Row = Returns<"studio_collections">[number];
const collection = ({ firsts: _firsts, pieces: _pieces, newest: _newest, ...c }: Row) =>
  isShelf(c.shelf) ? [{ ...c, shelf: c.shelf }] : [];

/** The files among these the viewer may change: their own, and all in a collection they keep. */
const yoursOf = (files: readonly TeamFile[], held: readonly Collection[], account: string) => {
  const kept = new Set(held.filter((c) => c.keeps).map((c) => c.id));
  return files.filter((a) => a.uploaded_by === account || kept.has(a.album)).map((a) => a.id);
};

export interface HomeRead {
  order: Shelf[];
  /** Whether Studio holds a file, whatever the filters. */
  any: boolean;
  /** What leads the front, where the page shows it. */
  featured: FeaturedPiece[];
  /** Every collection the viewer may add to, for the choice that comes before any file. */
  into: Collection[];
  shelves: { shelf: Shelf; collections: Shown[]; count: number }[];
  /** The newest files, or, while something is looked for, a page of those found. */
  files: Files;
}

/**
 * Studio's collections by category, and its newest files. Of one category, all its collections;
 * beside the others, the first of each.
 */
export async function studioHome(filters: Filters, account: string): Promise<HomeRead> {
  const db = await authClient();
  const from = (filters.page - 1) * MANY;
  const [order, any, featured, every, found, files] = await Promise.all([
    shelfOrder(),
    db.from("studio_assets").select("id", { count: "exact", head: true }),
    filters.q || filters.state || filters.shelf ? [] : studioFeatured(),
    collectionsOf(db, { state: null, q: "", shelf: null }).limit(ALL),
    filters.q || filters.state ? collectionsOf(db, filters).limit(ALL) : null,
    filters.q || filters.state
      ? inTurn(db, filters).range(from, from + MANY - 1)
      : filters.shelf
        ? null
        : inTurn(db, filters).limit(SOME),
  ]);
  failing(any, every, found, files);
  const all = (every.data ?? []).flatMap(collection);
  const rows = (found ?? every).data ?? [];
  const groups = order.flatMap((shelf) => {
    const held = rows.filter((c) => c.shelf === shelf);
    return held.length && (!filters.shelf || filters.shelf === shelf)
      ? [{ shelf, held: filters.shelf ? held : held.slice(0, SOME), count: held.length }]
      : [];
  });
  const ids = (files?.data ?? []).map((f) => f.id);
  const read = await byId(
    [...ids, ...groups.flatMap((g) => g.held.flatMap((c) => c.firsts))],
    teamRows(db),
  );
  const shown = ids.flatMap((id) => read.get(id) ?? []);
  return {
    order,
    any: !!any.count,
    featured,
    into: all.filter((c) => c.adds),
    shelves: groups.map(({ shelf, held, count }) => ({
      shelf,
      count,
      collections: held.flatMap((row) =>
        collection(row).map((c) => ({
          ...c,
          pieces: row.pieces,
          firsts: row.firsts.flatMap((id) => read.get(id) ?? []),
        })),
      ),
    })),
    files: { files: shown, yours: yoursOf(shown, all, account), count: files?.count ?? 0 },
  };
}

/** A file or a collection as the Featured page lists it. */
export type Piece = { of: string; title: string; live: boolean } & (
  | { file: TeamFile; held?: never }
  | { held: Shown; file?: never }
);
/** One that is featured: its own row's id, which the order is kept by, and where it stands. */
export type FeaturedPiece = Piece & FeaturedAt & { id: string };

/** Files and collections by their ids, whatever their state, a collection by its live files if it has any. */
async function piecesOf(db: Db, assets: readonly string[], albums: readonly string[]) {
  const of = (state: State | null) =>
    albums.length ? collectionsOf(db, { state, q: "", shelf: null }).in("id", albums) : null;
  const [live, all] = await Promise.all([of("review"), of(null)]);
  failing(live, all);
  const rows = new Map(
    [...(all?.data ?? []), ...(live?.data ?? [])].map((row) => [row.id, row] as const),
  );
  const files = await byId(
    [...assets, ...[...rows.values()].flatMap((r) => r.firsts)],
    teamRows(db),
  );
  const open = new Set((live?.data ?? []).map((r) => r.id));
  return new Map<string, Piece>([
    ...assets.flatMap((id) => {
      const file = files.get(id);
      return file
        ? [[id, { of: id, title: file.title, file, live: file.state === "review" }] as const]
        : [];
    }),
    ...[...rows.values()].flatMap((row) =>
      collection(row).map((c) => {
        const firsts = row.firsts.flatMap((id) => files.get(id) ?? []);
        return [
          c.id,
          {
            of: c.id,
            title: c.title,
            held: { ...c, pieces: row.pieces, firsts },
            live: open.has(c.id),
          },
        ] as const;
      }),
    ),
  ]);
}

/** All that is featured, in its order. */
export async function studioFeatured(): Promise<FeaturedPiece[]> {
  const db = await authClient();
  const { data, error } = await inFeaturedOrder(
    db.from("studio_featured").select("id,asset,album,place,featured_at"),
  );
  if (error) throw error;
  const pieces = await piecesOf(
    db,
    data.flatMap((r) => r.asset ?? []),
    data.flatMap((r) => r.album ?? []),
  );
  return data.flatMap((r) => {
    const piece = pieces.get(r.asset ?? r.album ?? "");
    return piece ? [{ ...piece, id: r.id, place: r.place, at: r.featured_at }] : [];
  });
}

/** Where one file or collection stands among the featured, or null where it is not. */
export async function featuredAt(id: string): Promise<FeaturedAt | null> {
  const db = await authClient();
  const { data, error } = await db
    .from("studio_featured")
    .select("place,featured_at")
    .or(`asset.eq.${id},album.eq.${id}`)
    .maybeSingle();
  if (error) throw error;
  return data ? { place: data.place, at: data.featured_at } : null;
}

/** Live collections and files to feature: what the words find, or the newest. */
export async function studioFeaturable(q: string, featured: readonly FeaturedPiece[]) {
  const db = await authClient();
  const has = new Set(featured.map((f) => f.of));
  const asked = { ...filtersOf({}), q, state: "review" as const };
  // Enough that what is featured already does not leave the list short.
  const most = SOME + has.size;
  const [albums, files] = await Promise.all([
    collectionsOf(db, asked).limit(most),
    inTurn(db, asked).limit(most),
  ]);
  failing(albums, files);
  const next = (rows: readonly { id: string }[] | null) =>
    (rows ?? []).flatMap((r) => (has.has(r.id) ? [] : r.id)).slice(0, SOME);
  const [held, found] = [next(albums.data), next(files.data)];
  const pieces = await piecesOf(db, found, held);
  const of = (ids: readonly string[]) => ids.flatMap((id) => pieces.get(id) ?? []);
  return { collections: of(held), files: of(found) };
}

/** Visibility belongs to the whole collection, independent of page and status filters. */
async function standingOfAlbum(db: Db, id: string) {
  const live: string[] = [],
    ready: string[] = [];
  let total = 0;
  for (;;) {
    const { data, error } = await db
      .from("studio_assets")
      .select("id,state,mime,medium,kind,source,origin,rights,terms,credit")
      .eq("album", id)
      .order("id")
      .range(total, total + 499);
    if (error) throw error;
    for (const file of data) {
      if (file.state === "review") live.push(file.id);
      if (file.state === "draft" && !gapsOf(file).length) ready.push(file.id);
    }
    total += data.length;
    if (data.length < 500) return { live, ready, total };
  }
}

/** One collection and its files, a style after another and each in its order, a page at a time. */
export async function studioCollection(id: string, filters: Filters, account: string) {
  const db = await authClient();
  const from = (filters.page - 1) * MOST_TOGETHER;
  const [album, told, featured, standingInfo, collaborators, invitees, kept] = await Promise.all([
    db.rpc("studio_collections", {}).eq("id", id).maybeSingle(),
    db.from("studio_albums").select("about,contributors,link,sort_by").eq("id", id).maybeSingle(),
    featuredAt(id),
    standingOfAlbum(db, id),
    // Without them the page still stands, and one can still be added.
    collaboratorsOf(db, "studio_album", id).catch((error: unknown) => {
      console.error(`studio collaborators ${id}:`, error);
      return [];
    }),
    db.rpc("studio_invitees", { p_id: id }),
    db.from("quran_reciter_albums").select("reciter").eq("album", id).maybeSingle(),
  ]);
  if (invitees.error) console.error("studio: who may be invited", invitees.error);
  failing(album, told, kept);
  const [held] = album.data ? collection(album.data) : [];
  if (!held || !told.data) return null;
  const files = await inCollection(
    db
      .from("studio_assets")
      .select("*", { count: "exact" })
      .eq("album", id)
      .in("state", standing(filters)),
    told.data.sort_by,
  ).range(from, from + MOST_TOGETHER - 1);
  failing(files);
  const shown = await recited(db, await opened(db, files.data ?? []));
  return {
    collection: held,
    recitation: kept.data?.reciter ?? null,
    standingInfo,
    featured,
    told: told.data,
    collaborators,
    invitees: invitees.data ?? [],
    files: { files: shown, yours: yoursOf(shown, [held], account), count: files.count ?? 0 },
  };
}

/** These files in the order asked for; what is gone is left out. */
export async function studioFiles(ids: readonly string[]): Promise<TeamFile[]> {
  const known = ids.filter(isUuid);
  if (!known.length) return [];
  const rows = await byId(known, teamRows(await authClient()));
  return known.flatMap((id) => rows.get(id) ?? []);
}
/** The files an address names together, by their codes or, for those just added, their ids. */
export async function studioFilesAt(asked: readonly string[]): Promise<TeamFile[]> {
  const named = asked.flatMap((v) => namedBy(v) ?? []);
  const codes = named.flatMap((n) => (n.by === "code" ? [n.key] : []));
  const { data, error } = codes.length
    ? await (await authClient()).from("studio_assets").select("id,code").in("code", codes)
    : { data: [], error: null };
  if (error) throw error;
  const of = new Map((data ?? []).map((f) => [f.code, f.id]));
  return studioFiles([
    ...new Set(named.flatMap((n) => (n.by === "id" ? n.key : (of.get(n.key) ?? [])))),
  ]);
}

export async function studioSaid(): Promise<Said> {
  const db = await authClient();
  const [labels, credits, collections, styles] = await Promise.all([
    db.rpc("studio_tags"),
    db
      .from("studio_assets")
      .select("credit,source")
      .order("updated_at", { ascending: false })
      .limit(200),
    collectionsOf(db, { state: null, q: "", shelf: null }).limit(ALL),
    db
      .from("studio_assets")
      .select("style")
      .neq("style", "")
      .order("updated_at", { ascending: false })
      .limit(1000),
  ]);
  // What may be changed rests on the collections, so without them there is no page.
  if (collections.error) throw collections.error;
  const failed = labels.error ?? credits.error ?? styles.error;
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
    collections: collections.data.flatMap(collection),
  };
}

/** The files among these the viewer may change, by what they may do in each one's collection. */
export const changeable = (files: readonly TeamFile[], said: Said, account: string) => {
  const yours = new Set(yoursOf(files, said.collections, account));
  return files.filter((a) => yours.has(a.id));
};
