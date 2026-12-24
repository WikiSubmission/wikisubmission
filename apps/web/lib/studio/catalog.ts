import "server-only";

import { createWsClient, isUuid } from "@ws/db";
import { cache } from "react";
import { serverSupabaseEnv, supabaseEnv } from "../auth/env";
import type { authClient } from "../auth/server";
import { timedFetch } from "../db-fetch";
import {
  type Asset,
  albumHref,
  BUCKET,
  fileHref,
  inTurns,
  SHAPES,
  type Shelf,
  type StudioAlbum,
  type StudioFile,
  shelves,
  type TeamFile,
  typeOf,
} from "./index";

/** How long a private address opens its file: a working day on one page. */
const OPENS_FOR = 8 * 60 * 60;

type Db = Awaited<ReturnType<typeof authClient>>;

/** The team's rows, each with a private address for what it holds. */
export async function opened(db: Db, rows: Asset[]): Promise<TeamFile[]> {
  const ids = [...new Set(rows.filter((a) => a.mime).map((a) => a.id))];
  const { data, error } = ids.length
    ? await db.storage.from(BUCKET).createSignedUrls(ids, OPENS_FOR)
    : { data: [], error: null };
  if (error) console.error("studio: the files' addresses", error);
  const src = new Map((data ?? []).map((s) => [s.path, s.signedUrl]));
  return rows.map((a) => ({ ...a, src: src.get(a.id) || null }));
}

/** The live files are read as a guest reads them, whoever is signed in. */
const guest = () => createWsClient({ ...serverSupabaseEnv(), fetch: timedFetch });
type Guest = ReturnType<typeof guest>;

/** All a guest may read of a file: everything but the account that uploaded it. */
const FIELDS =
  "id,filename,bytes,mime,title,medium,kind,description,credit,source,archival,origin,rights,terms,subjects,themes,moods,uses,details,state,album,place,style,created_at,updated_at";

/** What is live, the newest first. `review` is the stored word for it. */
const live = (db: Guest) =>
  db
    .from("studio_assets")
    .select(FIELDS, { count: "exact" })
    .eq("state", "review")
    .order("created_at", { ascending: false })
    .order("id");
type LiveRow = Omit<Asset, "uploaded_by">;

/*
 * The addresses already signed for live files, given again while they have half their time left,
 * so a browser that has a picture finds it in its cache on the next page.
 */
const signed = new Map<string, { src: string; until: number }>();
const MOST_KEPT = 5000;

/** Live rows with an address a browser opens for each, on the public host. */
async function shown(rows: LiveRow[]): Promise<StudioFile[]> {
  const now = Date.now();
  const kept = (id: string) => {
    const held = signed.get(id);
    return held && held.until - now > (OPENS_FOR * 1000) / 2 ? held.src : null;
  };
  const wanted = [...new Set(rows.map((a) => a.id))].filter((id) => !kept(id));
  if (wanted.length) {
    const { data, error } = await createWsClient({ ...supabaseEnv(), fetch: timedFetch })
      .storage.from(BUCKET)
      .createSignedUrls(wanted, OPENS_FOR);
    if (error) console.error("studio: the live files' addresses", error);
    if (signed.size > MOST_KEPT) signed.clear();
    for (const { path, signedUrl } of data ?? [])
      if (path && signedUrl) signed.set(path, { src: signedUrl, until: now + OPENS_FOR * 1000 });
  }
  return rows.map((a) => ({ ...a, src: kept(a.id) }));
}

/** The most ids one address carries. */
const IDS = 100;

/** Files by their ids, each read once however many places it stands in. */
export async function byId<F extends { id: string }>(
  ids: readonly string[],
  read: (ids: string[]) => Promise<F[]>,
): Promise<Map<string, F>> {
  const once = [...new Set(ids)];
  const chunks = Array.from({ length: Math.ceil(once.length / IDS) }, (_, i) =>
    once.slice(i * IDS, (i + 1) * IDS),
  );
  return new Map((await Promise.all(chunks.map(read))).flat().map((a) => [a.id, a]));
}

/** What a shelf, or all of Studio, asks of the live files. */
const asking = (shelf: Shelf | null, about: string) => ({
  p_states: ["review"],
  ...(shelf ? { p_shelf: shelf } : {}),
  p_about: about,
});
/** The live files, one of each collection in turn, so that no large one stands for all the rest. */
const inTurn = (db: Guest, shelf: Shelf | null, about = "") =>
  db
    .rpc("studio_files", asking(shelf, about), { count: "exact" })
    .order("turn")
    .order("created_at", { ascending: false })
    .order("id");
/** The collections with more than one live file there; one with a single file is seen as that file. */
const folds = (db: Guest, shelf: Shelf | null, about = "") =>
  db
    .rpc("studio_fold", asking(shelf, about), { count: "exact" })
    .gt("pieces", 1)
    .order("newest", { ascending: false })
    .order("album");
/** Folded collections with their names and their first files. */
async function named(
  db: Guest,
  rows: readonly { album: string; pieces: number; firsts: string[] }[],
  files: ReadonlyMap<string, StudioFile>,
): Promise<StudioAlbum[]> {
  if (!rows.length) return [];
  const { data, error } = await db
    .from("studio_albums")
    .select("id,title,credit,ai_label")
    .in(
      "id",
      rows.map((r) => r.album),
    );
  if (error) throw error;
  const held = new Map(data.map((a) => [a.id, a]));
  return rows.flatMap(({ album, pieces, firsts }) => {
    const a = held.get(album);
    return a ? [{ ...a, pieces, firsts: firsts.flatMap((id) => files.get(id) ?? []) }] : [];
  });
}
const liveRows = (db: Guest) => async (ids: string[]) => {
  const { data, error } = await live(db).in("id", ids);
  if (error) throw error;
  return shown(data);
};

export interface FrontShelf {
  shelf: Shelf;
  files: StudioFile[];
}

/** Studio's front: the newest of everything, the newest collections, then each shelf's first. */
export async function studioFront(
  newest: number,
  collections: number,
  each: Readonly<Record<Shelf, number>>,
) {
  const db = guest();
  const keys = Object.keys(shelves) as Shelf[];
  const [sets, all, ...read] = await Promise.all([
    folds(db, null).limit(collections),
    inTurn(db, null).limit(newest),
    ...keys.map((shelf) => inTurn(db, shelf).limit(each[shelf])),
  ]);
  for (const { error } of [sets, all, ...read]) if (error) throw error;
  // Read and signed once for the page: the newest stand on their shelves too.
  const files = await byId(
    [
      ...(sets.data ?? []).flatMap((s) => s.firsts),
      ...[all, ...read].flatMap((r) => (r.data ?? []).map((f) => f.id)),
    ],
    liveRows(db),
  );
  const shownOf = (r: typeof all) => (r.data ?? []).flatMap((f) => files.get(f.id) ?? []);
  return {
    newest: shownOf(all),
    collections: await named(db, sets.data ?? [], files),
    shelves: read.flatMap((r, i): FrontShelf[] => {
      const shelf = keys[i];
      const held = shownOf(r);
      return shelf && held.length ? [{ shelf, files: held }] : [];
    }),
  };
}

/** The largest picture shown outside Studio, whose tiles open the originals. */
const LIGHT = 4_000_000;

/** The newest pictures, seven light ones from every medium in turn, or none when there are fewer. */
export async function studioShapes(): Promise<StudioFile[]> {
  const db = guest();
  const newest = await inTurn(db, null).limit(IDS);
  if (newest.error) throw newest.error;
  const ids = newest.data.map((f) => f.id);
  if (ids.length < SHAPES) return [];
  const { data, error } = await live(db).in("id", ids).like("mime", "image/%").lte("bytes", LIGHT);
  if (error) throw error;
  const rows = new Map(data.map((a) => [a.id, a]));
  const chosen = inTurns(ids.flatMap((id) => rows.get(id) ?? [])).slice(0, SHAPES);
  const files = (await shown(chosen)).filter((f) => f.src);
  return files.length === SHAPES ? files : [];
}

/**
 * The newest works to draw a shelf's card from, or Studio's own: light pictures, and what is heard
 * on the shelves of sound, whose tiles stand for it. All of Studio is taken in turn from each medium.
 */
export async function studioCovers(shelf: Shelf | null, most: number): Promise<StudioFile[]> {
  const db = guest();
  const newest = await inTurn(db, shelf).limit(IDS);
  if (newest.error) throw newest.error;
  const ids = newest.data.map((f) => f.id);
  if (!ids.length) return [];
  const heard = shelf === "music" || shelf === "sound";
  const read = live(db).in("id", ids);
  const { data, error } = await (heard
    ? read.like("mime", "audio/%")
    : read.like("mime", "image/%").lte("bytes", LIGHT));
  if (error) throw error;
  const rows = new Map(data.map((a) => [a.id, a]));
  const works = ids.flatMap((id) => rows.get(id) ?? []);
  return shown((shelf ? works : inTurns(works)).slice(0, most));
}

interface ShelfAsked {
  about: string;
  page: number;
  size: number;
  /** How many collections stand over the files. */
  first: number;
  /** The collections alone. */
  only: boolean;
}

/** The most rows read for the words a shelf is narrowed by. */
const READ_FOR_TAGS = 1000;
const lower = (s: string) => s.toLowerCase();

/**
 * One shelf, or the newest of all, a page at a time, narrowed to a subject, and the subjects there.
 * A shelf's first collections stand over its files, or, where `only` asks for them, a page of them
 * alone.
 */
export async function studioShelf(
  shelf: Shelf | null,
  { about, page, size, first, only }: ShelfAsked,
) {
  const db = guest();
  const all = db.from("studio_assets").select("subjects").eq("state", "review");
  const tagged = await (shelf === "archives"
    ? all.eq("archival", true)
    : shelf
      ? all.eq("medium", shelf)
      : all
  ).limit(READ_FOR_TAGS);
  if (tagged.error) throw tagged.error;
  const spelled = new Map<string, { name: string; count: number }>();
  for (const { subjects } of tagged.data)
    for (const name of new Set(subjects)) {
      const held = spelled.get(lower(name)) ?? { name, count: 0 };
      held.count++;
      spelled.set(lower(name), held);
    }
  const subjects = [...spelled.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name),
  );
  const chosen = about ? spelled.get(lower(about)) : undefined;
  const from = (page - 1) * size;
  const [sets, held] = await Promise.all([
    shelf
      ? folds(db, shelf, about).range(only ? from : 0, only ? from + size - 1 : first - 1)
      : null,
    only ? null : inTurn(db, shelf, about).range(from, from + size - 1),
  ]);
  // Past the last page there is nothing to show, which is no failure.
  for (const read of [sets, held])
    if (read?.error && read.error.code !== "PGRST103") throw read.error;
  const ids = (held?.data ?? []).map((f) => f.id);
  const files = await byId([...(sets?.data ?? []).flatMap((s) => s.firsts), ...ids], liveRows(db));
  return {
    collections: await named(db, sets?.data ?? [], files),
    collected: sets?.count ?? 0,
    files: ids.flatMap((id) => files.get(id) ?? []),
    count: held?.count ?? 0,
    about: chosen?.name ?? about,
    subjects: subjects.map(({ name, count }) => ({ name, count })),
  };
}

/** One live file, or null. */
export const studioFile = cache(async (id: string): Promise<StudioFile | null> => {
  if (!isUuid(id)) return null;
  const db = guest();
  const { data, error } = await live(db).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? ((await shown([data]))[0] ?? null) : null;
});

/** What serving a live file from its own address asks of it, or null. It signs nothing. */
export async function studioRaw(id: string) {
  const { data, error } = await guest()
    .from("studio_assets")
    .select("id,filename,bytes,mime,rights,terms,updated_at")
    .eq("state", "review")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** The most files an album shows. */
const ALBUM = 1000;

/** A live album and its files in their order, a style after another; null when none is live. */
export const studioAlbum = cache(async (id: string) => {
  if (!isUuid(id)) return null;
  const db = guest();
  const [album, files] = await Promise.all([
    db.from("studio_albums").select("id,title,shelf,credit,ai_label").eq("id", id).maybeSingle(),
    db
      .from("studio_assets")
      .select(FIELDS)
      .eq("state", "review")
      .eq("album", id)
      .order("style")
      .order("place", { nullsFirst: false })
      .order("created_at")
      .order("id")
      .limit(ALBUM),
  ]);
  if (album.error ?? files.error) throw album.error ?? files.error;
  if (!album.data || !files.data?.length) return null;
  const styles = [...new Set(files.data.map((a) => a.style))];
  return { ...album.data, files: files.data, styles };
});
/** Some of an album's files, each with an address a browser opens. */
export const albumShown = (files: LiveRow[]) => shown(files);

/** What goes with a file: others that share a subject, a mood or a use, those that share most first. */
export async function studioAlike(file: LiveRow, most: number): Promise<StudioFile[]> {
  const db = guest();
  const keys = ["subjects", "moods", "uses"] as const;
  const read = await Promise.all(
    keys
      .filter((key) => file[key].length)
      .map((key) =>
        live(db)
          .overlaps(key, file[key])
          .neq("id", file.id)
          .limit(most * 2),
      ),
  );
  const found = new Map<string, { row: LiveRow; shared: number }>();
  for (const { data, error } of read) {
    if (error) {
      console.error("studio: what goes with a file", error);
      continue;
    }
    for (const row of data) {
      // Its own album is a step away already.
      if (file.album && row.album === file.album) continue;
      const shared = keys.reduce((n, k) => n + row[k].filter((t) => file[k].includes(t)).length, 0);
      found.set(row.id, { row, shared });
    }
  }
  const albums = new Set<string>();
  const rows = [...found.values()]
    .sort((a, b) => b.shared - a.shared)
    // One of an album speaks for the rest of it.
    .filter(({ row }) => {
      if (!row.album) return true;
      if (albums.has(row.album)) return false;
      albums.add(row.album);
      return true;
    })
    .slice(0, most);
  return shown(rows.map((r) => r.row));
}

/** What Studio's search looks through: the newest, by title, type and tags. */
export async function studioEntries() {
  const db = guest();
  const [albums, { data, error }] = await Promise.all([
    db.from("studio_albums").select("id,title,shelf,credit").order("title").limit(READ_FOR_TAGS),
    db
      .from("studio_assets")
      .select("id,title,medium,kind,mime,archival,album,style,credit,subjects,themes,moods,uses")
      .eq("state", "review")
      .order("created_at", { ascending: false })
      .limit(READ_FOR_TAGS),
  ]);
  if (error ?? albums.error) throw error ?? albums.error;
  const named = new Map((albums.data ?? []).map((a) => [a.id, a.title]));
  const files = (data ?? []).map((a) => ({
    id: a.id,
    href: fileHref(a.id),
    album: a.album,
    title: a.title,
    medium: a.medium,
    shelf: a.medium,
    archival: a.archival,
    type: typeOf(a),
    words: [
      named.get(a.album ?? "") ?? "",
      a.style,
      a.credit,
      ...a.subjects,
      ...a.themes,
      ...a.moods,
      ...a.uses,
    ].join(" "),
  }));
  return [
    ...(albums.data ?? []).map((a) => ({
      id: a.id,
      href: albumHref(a.id),
      album: null,
      title: a.title,
      medium: "album",
      shelf: a.shelf,
      archival: false,
      type: "Collection",
      words: a.credit,
    })),
    ...files,
  ];
}
