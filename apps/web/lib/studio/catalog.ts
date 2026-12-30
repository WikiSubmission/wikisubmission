import "server-only";

import { createWsClient, isUuid } from "@ws/db";
import { cache } from "react";
import { serverSupabaseEnv, supabaseEnv } from "../auth/env";
import type { authClient } from "../auth/server";
import { peopleNamed } from "../collaborators/index";
import { peopleOf } from "../collaborators/read";
import { timedFetch } from "../db-fetch";
import { languageLabel, reciterPicture } from "../quran/recitations";
import {
  type Asset,
  albumHref,
  BUCKET,
  codeOf,
  fileHref,
  inTurns,
  orderedShelves,
  type Shelf,
  type StudioAlbum,
  type StudioFile,
  type StudioThing,
  stillOf,
  type TeamFile,
  typeOf,
} from "./index";

/** How long a private address opens its file: a working day on one page. */
const OPENS_FOR = 8 * 60 * 60;

type Db = Awaited<ReturnType<typeof authClient>>;

/** What Storage keeps of a file: itself, and its still. */
const paths = (a: Pick<Asset, "id" | "still">) => [a.id, ...(a.still ? [stillOf(a.id)] : [])];

// The public address is reused for hours, but a contributor may replace its JPEG in between.
const posterFor = (a: Pick<Asset, "still" | "updated_at">, url?: string | null) =>
  a.still && url
    ? `${url}${url.includes("?") ? "&" : "?"}v=${encodeURIComponent(a.updated_at)}`
    : null;

export const shelfOrder = cache(async () => {
  const { data, error } = await guest().from("studio_order").select("shelves").maybeSingle();
  if (error) console.warn("Studio category order unavailable", error.message);
  return orderedShelves(data?.shelves);
});

/** Apply the same order before pagination on either side of Studio. */
export function inCollection<
  T extends {
    order(
      column: "style" | "place" | "title" | "created_at" | "id",
      options?: { ascending?: boolean; nullsFirst?: boolean },
    ): T;
  },
>(query: T, sort: string) {
  let rows = query.order("style");
  if (sort === "custom") rows = rows.order("place", { nullsFirst: false });
  if (sort === "name") rows = rows.order("title");
  return rows.order("created_at", { ascending: sort !== "newest" }).order("id");
}

/** The team's rows, each with a private address for what it holds. */
export async function opened(db: Db, rows: Asset[]): Promise<TeamFile[]> {
  const ids = [...new Set(rows.filter((a) => a.mime).flatMap(paths))];
  const { data, error } = ids.length
    ? await db.storage.from(BUCKET).createSignedUrls(ids, OPENS_FOR)
    : { data: [], error: null };
  if (error) console.error("studio: the files' addresses", error);
  const src = new Map((data ?? []).map((s) => [s.path, s.signedUrl]));
  return rows.map((a) => ({
    ...a,
    src: src.get(a.id) || null,
    poster: posterFor(a, src.get(stillOf(a.id))),
  }));
}

/** The live files are read as a guest reads them, whoever is signed in. */
const guest = (link?: string) =>
  createWsClient({ ...serverSupabaseEnv(), fetch: timedFetch, ...(link && { link }) });
type Guest = ReturnType<typeof guest>;

/** All a guest may read of a file: everything but the account that uploaded it. */
const FIELDS =
  "id,code,filename,bytes,mime,title,medium,kind,description,credit,source,archival,origin,rights,terms,subjects,themes,moods,uses,details,state,album,place,style,width,height,still,was_live,created_at,updated_at,studio_albums(title,picture_path)";

/** What is live, the newest first. `review` is the stored word for it. */
const live = (db: Guest) =>
  db
    .from("studio_assets")
    .select(FIELDS, { count: "exact" })
    .eq("state", "review")
    .order("created_at", { ascending: false })
    .order("id");
type LiveRow = Omit<Asset, "uploaded_by"> & {
  studio_albums: { title: string; picture_path: string } | null;
};

/*
 * The addresses already signed for live files, given again while they have half their time left,
 * so a browser that has a picture finds it in its cache on the next page.
 */
const signed = new Map<string, { src: string; until: number }>();
const MOST_KEPT = 5000;

/** Live rows with an address a browser opens for each, on the public host. */
async function shown(rows: LiveRow[], link?: string): Promise<StudioFile[]> {
  const now = Date.now();
  const kept = (path: string) => {
    const held = signed.get(path);
    return held && held.until - now > (OPENS_FOR * 1000) / 2 ? held.src : null;
  };
  const wanted = [...new Set(rows.flatMap(paths))].filter((path) => !kept(path));
  if (wanted.length) {
    const { data, error } = await createWsClient({
      ...supabaseEnv(),
      fetch: timedFetch,
      ...(link && { link }),
    })
      .storage.from(BUCKET)
      .createSignedUrls(wanted, OPENS_FOR);
    if (error) console.error("studio: the live files' addresses", error);
    if (signed.size > MOST_KEPT) signed.clear();
    for (const { path, signedUrl } of data ?? [])
      if (path && signedUrl) signed.set(path, { src: signedUrl, until: now + OPENS_FOR * 1000 });
  }
  return rows.map(({ studio_albums: set, ...a }) => ({
    ...a,
    ...(set && { collection: { title: set.title, picture: albumPicture(set.picture_path) } }),
    src: kept(a.id),
    poster: posterFor(a, kept(stillOf(a.id))),
  }));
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
/**
 * The live files, one of each collection in turn, so that no large one stands for all the rest. A
 * recitation has one alone, which stands for the whole of it (`things`).
 */
const inTurn = (db: Guest, shelf: Shelf | null, about = "") =>
  db
    .rpc("studio_files", asking(shelf, about), { count: "exact" })
    .or("recited.is.false,turn.eq.1")
    .order("turn")
    .order("created_at", { ascending: false })
    .order("id");
/** Those files but for the ones in a collection the page shows already, or in a recitation. */
function beside(all: ReturnType<typeof inTurn>, albums: readonly string[]) {
  const files = all.is("recited", false);
  return albums.length ? files.not("album", "in", `(${albums.join(",")})`) : files;
}
/**
 * The collections with more than one live file there, the newest first; one with a single file is seen
 * as that file. The recitations follow, however few suras each has, in the order readers are offered them.
 */
const folds = (db: Guest, shelf: Shelf | null, about = "") =>
  db
    .rpc("studio_fold", asking(shelf, about), { count: "exact" })
    .or("pieces.gt.1,place.not.is.null")
    .order("place", { nullsFirst: true })
    .order("newest", { ascending: false })
    .order("album");
type Fold = { album: string; pieces: number; firsts: string[] };
/** These collections folded, whatever they hold. */
async function folded(db: Guest, albums: readonly string[]): Promise<Fold[]> {
  if (!albums.length) return [];
  const { data, error } = await db
    .rpc("studio_fold", asking(null, ""))
    .in("album", [...new Set(albums)]);
  if (error) throw error;
  return data;
}
type Turn = { id: string; album: string; recited: boolean };
/** The recitations among a list's rows, which are shown as collections. */
const recitedIn = (rows: readonly Turn[]) => rows.filter((r) => r.recited).map((r) => r.album);
/** What a list shows for its rows, in their order: a file, or the recitation it stands for. */
const things = (
  rows: readonly Turn[],
  files: ReadonlyMap<string, StudioFile>,
  albums: readonly StudioAlbum[],
) =>
  rows.flatMap(({ id, album, recited }): StudioThing[] => {
    const set = recited ? albums.find((a) => a.id === album) : undefined;
    if (set) return [{ album: set }];
    const file = files.get(id);
    return file && !recited ? [{ file }] : [];
  });
/** A collection's own picture, which a recitation's takes from its reciter. */
const albumPicture = (path: string) => reciterPicture(supabaseEnv().url, { picture_path: path });
/** Folded collections with their names and their first files. */
async function named(
  db: Guest,
  rows: readonly Fold[],
  files: ReadonlyMap<string, StudioFile>,
): Promise<StudioAlbum[]> {
  if (!rows.length) return [];
  const { data, error } = await db
    .from("studio_albums")
    .select("id,code,title,credit,ai_label,language,picture_path")
    .in(
      "id",
      rows.map((r) => r.album),
    );
  if (error) throw error;
  const held = new Map(data.map((a) => [a.id, a]));
  return rows.flatMap(({ album, pieces, firsts }) => {
    const a = held.get(album);
    return a
      ? [
          {
            ...a,
            picture: albumPicture(a.picture_path),
            pieces,
            firsts: firsts.flatMap((id) => files.get(id) ?? []),
          },
        ]
      : [];
  });
}
const liveRows = (db: Guest) => async (ids: string[]) => {
  const { data, error } = await live(db).in("id", ids);
  if (error) throw error;
  return shown(data);
};

/** The newest works and the shelves that hold something, for a page that leads to Studio. */
export async function studioNewest(most: number) {
  const db = guest();
  const keys = await shelfOrder();
  const [all, ...any] = await Promise.all([
    inTurn(db, null).limit(most),
    ...keys.map((shelf) => inTurn(db, shelf).limit(1)),
  ]);
  for (const { error } of [all, ...any]) if (error) throw error;
  const rows = all.data ?? [];
  const sets = await folded(db, recitedIn(rows));
  const files = await byId(
    [...rows.map((f) => f.id), ...sets.flatMap((s) => s.firsts)],
    liveRows(db),
  );
  return {
    newest: things(rows, files, await named(db, sets, files)),
    shelves: keys.filter((_, i) => any[i]?.data?.length),
  };
}

/** The most things the front's Featured row holds. */
const FEATURES = 24;
/** What the team features, in its order: by the place set by hand, and before that the last featured first. */
export const inFeaturedOrder = <
  T extends {
    order(
      column: "place" | "featured_at" | "id",
      options?: { ascending?: boolean; nullsFirst?: boolean },
    ): T;
  },
>(
  query: T,
) =>
  query.order("place", { nullsFirst: true }).order("featured_at", { ascending: false }).order("id");
/** The live files and folded collections among them, by id. Without them the front still stands. */
async function featuredOn(db: Guest) {
  const { data, error } = await inFeaturedOrder(
    db.from("studio_featured").select("asset,album"),
  ).limit(FEATURES);
  if (error) console.error("studio: what is featured", error);
  const rows = data ?? [];
  const sets = await folded(
    db,
    rows.flatMap((r) => r.album ?? []),
  ).catch((failed: unknown) => {
    console.error("studio: the featured collections", failed);
    return [];
  });
  return { rows, sets };
}

export interface FrontShelf {
  shelf: Shelf;
  collections: StudioAlbum[];
  files: StudioFile[];
}

/**
 * Studio's front: what is featured, the newest of everything, one of each collection in turn and then further into
 * them, the shelves that hold something, and on each its newest collections and then its first files
 * that no collection on the page holds.
 */
export async function studioFront(
  newest: number,
  collections: number,
  each: Readonly<Record<Shelf, number>>,
) {
  const db = guest();
  const keys = await shelfOrder();
  const [chosen, all, ...any] = await Promise.all([
    featuredOn(db),
    inTurn(db, null).limit(newest),
    ...keys.map((shelf) => inTurn(db, shelf).limit(1)),
  ]);
  for (const { error } of [all, ...any]) if (error) throw error;
  const there = keys.filter((_, i) => any[i]?.data?.length);
  const sets = await Promise.all(there.map((shelf) => folds(db, shelf).limit(collections)));
  for (const { error } of sets) if (error) throw error;
  // A collection stands once, on the first shelf that has it: the archives share theirs.
  const taken = new Set<string>();
  const own = sets.map((read) =>
    (read.data ?? []).filter(({ album }) => !taken.has(album) && !!taken.add(album)),
  );
  const [recited, ...read] = await Promise.all([
    folded(db, recitedIn(all.data ?? [])),
    ...there.map((shelf) => beside(inTurn(db, shelf), [...taken]).limit(each[shelf])),
  ]);
  for (const { error } of read) if (error) throw error;
  // Read and signed once for the page: the newest stand on their shelves too.
  const files = await byId(
    [
      ...[...own.flat(), ...chosen.sets, ...recited].flatMap((s) => s.firsts),
      ...chosen.rows.flatMap((r) => r.asset ?? []),
      ...[all, ...read].flatMap((r) => (r.data ?? []).map((f) => f.id)),
    ],
    liveRows(db),
  );
  const shownOf = (r: typeof all) => (r.data ?? []).flatMap((f) => files.get(f.id) ?? []);
  const [led, voices, ...albums] = await Promise.all(
    [chosen.sets, recited, ...own].map((rows) => named(db, rows, files)),
  );
  return {
    featured: chosen.rows.flatMap(({ asset, album }): StudioThing[] => {
      const file = asset ? files.get(asset) : undefined;
      if (file) return [{ file }];
      const set = led?.find((a) => a.id === album);
      return set ? [{ album: set }] : [];
    }),
    newest: shownOf(all),
    recent: things(all.data ?? [], files, voices ?? []),
    there,
    shelves: there.flatMap((shelf, i): FrontShelf[] => {
      const row = read[i];
      const held = row ? shownOf(row) : [];
      const folded = albums[i] ?? [];
      return held.length || folded.length ? [{ shelf, collections: folded, files: held }] : [];
    }),
  };
}

/** The largest picture shown outside Studio, whose tiles open the originals. */
const LIGHT = 4_000_000;
/** What there is a picture of to show there: a still, or a light picture itself. */
const PICTURED = `still.is.true,and(mime.like.image/*,bytes.lte.${LIGHT})`;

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
  const { data, error } = await (heard ? read.like("mime", "audio/%") : read.or(PICTURED));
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

/** The collections that are recitations, in the order readers are offered them. */
const recitations = cache(async (db: Guest): Promise<string[]> => {
  const { data, error } = await db.rpc("studio_recited").order("place");
  if (error) throw error;
  return data.map((r) => r.album);
});

/** The most rows read for the words a shelf is narrowed by. */
const READ_FOR_TAGS = 1000;
const lower = (s: string) => s.toLowerCase();

/**
 * One shelf, or the newest of all, a page at a time, narrowed to a subject, and the subjects there.
 * A shelf's first collections stand over the files that are not in them, or, where `only` asks for
 * them, a page of them alone.
 */
export async function studioShelf(
  shelf: Shelf | null,
  { about, page, size, first, only }: ShelfAsked,
) {
  const db = guest();
  const marked = await recitations(db);
  const all = db.from("studio_assets").select("subjects,album").eq("state", "review");
  const there =
    shelf === "archives" ? all.eq("archival", true) : shelf ? all.eq("medium", shelf) : all;
  // A recitation counts once, by its first suras, or its hundred would lead every list of subjects.
  const [tagged, voices] = await Promise.all([
    (marked.length ? there.not("album", "in", `(${marked.join(",")})`) : there).limit(
      READ_FOR_TAGS,
    ),
    marked.length && (!shelf || shelf === "sound")
      ? db
          .from("studio_albums")
          .select("id,studio_assets(subjects)")
          .in("id", marked)
          .limit(1, { referencedTable: "studio_assets" })
      : null,
  ]);
  const unread = tagged.error ?? voices?.error;
  if (unread) throw unread;
  const spelled = new Map<string, { name: string; count: number }>();
  for (const { subjects } of [
    ...(tagged.data ?? []),
    ...(voices?.data ?? []).flatMap((a) => a.studio_assets),
  ])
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
  // Narrowed to a subject, it is the files that answer, and the recitations, which have none to show.
  const every = shelf ? folds(db, shelf, about) : null;
  const sets = every
    ? await (about ? every.not("place", "is", null) : every).range(
        only ? from : 0,
        only ? from + size - 1 : first - 1,
      )
    : null;
  const seen = (sets?.data ?? []).map((s) => s.album);
  const list = inTurn(db, shelf, about);
  const held = only ? null : await (shelf ? beside(list, seen) : list).range(from, from + size - 1);
  // Past the last page there is nothing to show, which is no failure.
  for (const read of [sets, held])
    if (read?.error && read.error.code !== "PGRST103") throw read.error;
  const rows = held?.data ?? [];
  const recited = await folded(db, recitedIn(rows));
  const files = await byId(
    [...[...(sets?.data ?? []), ...recited].flatMap((s) => s.firsts), ...rows.map((f) => f.id)],
    liveRows(db),
  );
  const [collections, voiced] = await Promise.all(
    [sets?.data ?? [], recited].map((r) => named(db, r, files)),
  );
  return {
    collections: collections ?? [],
    collected: sets?.count ?? 0,
    things: things(rows, files, voiced ?? []),
    count: held?.count ?? 0,
    about: chosen?.name ?? about,
    subjects: subjects.map(({ name, count }) => ({ name, count })),
  };
}

/** The column an address names a file or a collection by and its value there, or null where it names neither. */
function keyOf(v: string) {
  if (isUuid(v)) return { by: "id", key: v } as const;
  const key = codeOf(v);
  return key ? ({ by: "code", key } as const) : null;
}

/** One live file, by its id or its code, or null. */
export const studioFile = cache(async (id: string): Promise<StudioFile | null> => {
  const named = keyOf(id);
  if (!named) return null;
  const { by, key } = named;
  // The database gives a guest what is live, and the unlisted file this address names.
  const { data, error } = await guest(key)
    .from("studio_assets")
    .select(FIELDS)
    .eq(by, key)
    .maybeSingle();
  if (error) throw error;
  return data ? ((await shown([data], key))[0] ?? null) : null;
});

/** What serving a live file from its own address asks of it, or null. It signs nothing. */
export async function studioRaw(id: string) {
  const named = keyOf(id);
  if (!named) return null;
  const { by, key } = named;
  const { data, error } = await guest(key)
    .from("studio_assets")
    .select("id,code,filename,bytes,mime,rights,terms,updated_at")
    .eq(by, key)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export interface StudioRecitation {
  reciter: string;
  suras: Array<{ chapter: number; verses: Array<{ verse: number; bytes: number; mark: string }> }>;
}
/**
 * The verses of a recitation's live file, or of every live file of its collection, or null where the id
 * is no recitation's. They are the recitation's own files, so one recorded again is had at once.
 */
export const studioRecitation = cache(async (id: string): Promise<StudioRecitation | null> => {
  if (!isUuid(id)) return null;
  const { data, error } = await guest().rpc("studio_recitation", { p_id: id });
  if (error) throw error;
  const held = data as {
    reciter: string;
    suras: Array<{ chapter: number; verses: Array<[number, number, string]> }>;
  } | null;
  return (
    held && {
      reciter: held.reciter,
      suras: held.suras.map(({ chapter, verses }) => ({
        chapter,
        verses: verses.map(([verse, bytes, mark]) => ({ verse, bytes, mark })),
      })),
    }
  );
});

/** The most files an album shows. */
const ALBUM = 1000;

/** A live album, by its id or its code, and its files in their order, a style after another; null when none is live. */
export const studioAlbum = cache(async (id: string) => {
  const named = keyOf(id);
  if (!named) return null;
  const { by, key } = named;
  const db = guest(key);
  const album = await db
    .from("studio_albums")
    .select(
      "id,code,title,shelf,credit,ai_label,language,picture_path,about,contributors,link,sort_by",
    )
    .eq(by, key)
    .maybeSingle();
  if (album.error) throw album.error;
  if (!album.data) return null;
  const files = await inCollection(
    db.from("studio_assets").select(FIELDS).eq("album", album.data.id),
    album.data.sort_by,
  ).limit(ALBUM);
  if (files.error) throw files.error;
  if (!album.data || !files.data?.length) return null;
  const styles = [...new Set(files.data.map((a) => a.style))];
  // Without them the collection still stands.
  const people = await peopleOf(db, "studio_album", album.data.id).catch((error: unknown) => {
    console.error(`studio people ${album.data?.id}:`, error);
    return [];
  });
  return {
    ...album.data,
    people: peopleNamed(people, album.data.contributors),
    picture: albumPicture(album.data.picture_path),
    files: files.data,
    styles,
  };
});
/** Some of an album's files, each with an address a browser opens. */
export const albumShown = (files: LiveRow[], link?: string) => shown(files, link);

/**
 * What goes with a file: others that share a subject, a mood or a use, those that share most first.
 * With a recitation's sura it is the other recitations, those in its language first.
 */
export async function studioAlike(
  file: Omit<LiveRow, "studio_albums">,
  most: number,
): Promise<StudioThing[]> {
  const db = guest();
  const recited = await recitations(db);
  if (recited.includes(file.album)) {
    const sets = await folded(db, recited);
    const albums = await named(
      db,
      sets,
      await byId(
        sets.flatMap((s) => s.firsts),
        liveRows(db),
      ),
    );
    const spoken = albums.find((a) => a.id === file.album)?.language;
    return albums
      .filter((a) => a.id !== file.album)
      .sort(
        (a, b) =>
          Number(b.language === spoken) - Number(a.language === spoken) ||
          recited.indexOf(a.id) - recited.indexOf(b.id),
      )
      .slice(0, most)
      .map((album) => ({ album }));
  }
  const keys = ["subjects", "moods", "uses"] as const;
  const read = await Promise.all(
    keys
      .filter((key) => file[key].length)
      .map((key) => {
        const shared = live(db).overlaps(key, file[key]).neq("id", file.id);
        return (
          recited.length ? shared.not("album", "in", `(${recited.join(",")})`) : shared
        ).limit(most * 2);
      }),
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
  return (await shown(rows.map((r) => r.row))).map((f) => ({ file: f }));
}

/** The suras of a whole recitation. */
const SURAS = 114;
/**
 * What Studio's search looks through: the newest, by title, type and tags. A recitation's suras are
 * among them for the way down to each, and are not found: their recitation is.
 */
export async function studioEntries() {
  const db = guest();
  const recited = await recitations(db);
  const within = `(${recited.join(",")})`;
  const files = db
    .from("studio_assets")
    .select("id,code,title,medium,kind,mime,archival,album,style,credit,subjects,themes,moods,uses")
    .eq("state", "review")
    .order("created_at", { ascending: false })
    .limit(READ_FOR_TAGS);
  const [albums, { data, error }, ...suras] = await Promise.all([
    db
      .from("studio_albums")
      .select("id,code,title,shelf,credit,language")
      .order("title")
      .limit(READ_FOR_TAGS),
    recited.length ? files.not("album", "in", within) : files,
    ...recited.map((album) =>
      db
        .from("studio_assets")
        .select("id,code,title,album")
        .eq("state", "review")
        .eq("album", album)
        .limit(SURAS),
    ),
  ]);
  const unread = error ?? albums.error ?? suras.find((s) => s.error)?.error;
  if (unread) throw unread;
  const named = new Map((albums.data ?? []).map((a) => [a.id, a.title]));
  const found = (data ?? []).map((a) => ({
    id: a.id,
    href: fileHref(a),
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
      href: albumHref(a),
      album: null,
      title: a.title,
      medium: "album",
      shelf: a.shelf,
      archival: false,
      type: "Collection",
      words: [a.credit, a.language && languageLabel(a.language)].join(" "),
    })),
    ...found,
    ...suras.flatMap((s) =>
      (s.data ?? []).map((a) => ({
        id: a.id,
        href: fileHref(a),
        album: a.album,
        title: a.title,
        medium: "sound",
        shelf: "sound",
        archival: false,
        type: "",
        words: "",
        within: true,
      })),
    ),
  ];
}
