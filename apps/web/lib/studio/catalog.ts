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
  type Shelf,
  type StudioFile,
  type StudioItem,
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

/** A row of `studio_fold`: a file, or an album folded to its first files. */
interface Fold {
  id: string;
  album: string | null;
  pieces: number;
  firsts: string[];
}
/** The most ids one address carries. */
const IDS = 100;

/**
 * Folds as a page shows them, for a guest or for the team: `read` gives the rows of some ids. An
 * album with one file here is that file.
 */
export async function unfolded<F extends { id: string }>(
  db: Pick<Db, "from">,
  folds: Fold[],
  read: (ids: string[]) => Promise<F[]>,
): Promise<Array<StudioItem<F> | null>> {
  const ids = [...new Set(folds.flatMap((f) => (f.pieces > 1 ? f.firsts : [f.id])))];
  const albums = [...new Set(folds.flatMap((f) => (f.pieces > 1 && f.album ? [f.album] : [])))];
  const chunks = Array.from({ length: Math.ceil(ids.length / IDS) }, (_, i) =>
    ids.slice(i * IDS, (i + 1) * IDS),
  );
  const [named, ...rows] = await Promise.all([
    albums.length ? db.from("studio_albums").select("id,title").in("id", albums) : null,
    ...chunks.map(read),
  ]);
  if (named?.error) throw named.error;
  const titles = new Map((named?.data ?? []).map((a) => [a.id, a.title]));
  const files = new Map(rows.flat().map((a) => [a.id, a]));
  return folds.map((f) => {
    const file = files.get(f.id);
    if (!file) return null;
    const title = f.album && f.pieces > 1 ? titles.get(f.album) : undefined;
    return {
      file,
      album:
        f.album && title
          ? {
              id: f.album,
              title,
              pieces: f.pieces,
              firsts: f.firsts.flatMap((id) => files.get(id) ?? []),
            }
          : null,
    };
  });
}

/** The newest live files of a shelf, or of all, each album folded to one. */
const folds = (db: Guest, shelf: Shelf | null, about = "") =>
  db
    .rpc(
      "studio_fold",
      { p_states: ["review"], ...(shelf ? { p_shelf: shelf } : {}), p_about: about },
      { count: "exact" },
    )
    .order("newest", { ascending: false })
    .order("id");
const liveRows = (db: Guest) => async (ids: string[]) => {
  const { data, error } = await live(db).in("id", ids);
  if (error) throw error;
  return shown(data);
};

export interface FrontShelf {
  shelf: Shelf;
  items: StudioItem[];
}

/** Studio's front: the newest of everything, then each shelf's first. */
export async function studioFront(newest: number, each: Readonly<Record<Shelf, number>>) {
  const db = guest();
  const keys = Object.keys(shelves) as Shelf[];
  const read = await Promise.all([
    folds(db, null).limit(newest),
    ...keys.map((shelf) => folds(db, shelf).limit(each[shelf])),
  ]);
  for (const { error } of read) if (error) throw error;
  // Read and signed once for the page: the newest stand on their shelves too.
  const items = await unfolded(
    db,
    read.flatMap((r) => r.data ?? []),
    liveRows(db),
  );
  let at = 0;
  const [first, ...rest] = read.map((r) => {
    const from = at;
    at += r.data?.length ?? 0;
    return items.slice(from, at).filter((i) => i !== null);
  });
  return {
    newest: first ?? [],
    shelves: rest.flatMap((held, i): FrontShelf[] => {
      const shelf = keys[i];
      return shelf && held.length ? [{ shelf, items: held }] : [];
    }),
  };
}

/** The most rows read for the words a shelf is narrowed by. */
const READ_FOR_TAGS = 1000;
const lower = (s: string) => s.toLowerCase();

/** One shelf, or the newest of all, a page at a time, narrowed to a subject, and the subjects there. */
export async function studioShelf(shelf: Shelf | null, about: string, page: number, size: number) {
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
  const { data, count, error } = await folds(db, shelf, about).range(from, from + size - 1);
  // Past the last page there is nothing to show, which is no failure.
  if (error && error.code !== "PGRST103") throw error;
  return {
    items: (await unfolded(db, data ?? [], liveRows(db))).filter((i) => i !== null),
    count: count ?? 0,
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

/** The most files an album shows. */
const ALBUM = 1000;

/** A live album and its files in their order, a style after another; null when none is live. */
export const studioAlbum = cache(async (id: string) => {
  if (!isUuid(id)) return null;
  const db = guest();
  const [album, files] = await Promise.all([
    db.from("studio_albums").select("id,title").eq("id", id).maybeSingle(),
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
    db.from("studio_albums").select("id,title").order("title").limit(READ_FOR_TAGS),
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
      archival: false,
      type: "Album",
      words: "",
    })),
    ...files,
  ];
}
