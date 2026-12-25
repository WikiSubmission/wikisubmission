import type { Row } from "@ws/db";
import {
  STUDIO_LISTS,
  STUDIO_LOOK_KEYS,
  type StudioFill,
  studioGaps,
  studioSeen,
} from "@ws/db/contract";
import {
  type Asset,
  DEFAULT_TERMS,
  holds,
  isShare,
  type Shelf,
  type TagKey,
  terms,
} from "../../../../lib/studio/index.ts";

// How one file or many are spoken of at once, apart from how that is drawn, so it can be tested.

/** What can be changed of a file. */
export type FilePatch = Partial<
  Pick<
    Asset,
    | "title"
    | "medium"
    | "kind"
    | "description"
    | "credit"
    | "source"
    | "origin"
    | "rights"
    | "terms"
    | "archival"
    | "state"
    | "details"
    | "album"
    | "place"
    | "style"
    | TagKey
  >
>;
export interface FileChange {
  id: string;
  patch: FilePatch;
}

/** What is said of a collection, and so of the files in it. */
export type AlbumPatch = Partial<
  Pick<Row<"studio_albums">, "title" | "ai_label" | "credit" | "source" | "rights" | "terms">
>;

/** Who may add to a collection. Developers and above may whichever it is. */
export type Access = "all" | "closed" | "invited";

/** One who may be invited to a collection, and whether they are. */
export interface Invitee {
  member: string;
  name: string;
  invited: boolean;
}

/** What a collection may also say of itself on its page. */
export type Told = Pick<Row<"studio_albums">, "about" | "contributors" | "link">;

/** The most files set together: a set of all 114 chapters, and an address that still holds them. */
export const MOST_TOGETHER = 150;

/** The facts a file needs before it is live, a community share its credit alone. */
export const FACTS = ["kind", "credit", "source", "rights", "terms"] as const;
/** Those, and how it was made, which is said only where someone wants to. */
export type Fact = (typeof FACTS)[number] | "origin";

type FileFacts = Pick<Asset, Fact | "medium" | "mime">;
const empty = (a: FileFacts, key: Fact) =>
  key === "rights" ? a.rights === "pending" : !a[key].trim();
const lacks = (a: FileFacts, key: Fact) =>
  key !== "origin" && empty(a, key) && (key === "credit" || !isShare(a));

export interface Standing {
  /** What every file that has an answer says, or null where they differ or none has one. */
  value: string | null;
  /** Whether what they say is not one and the same. */
  differ: boolean;
  /** How many have no answer and need one. */
  missing: number;
  /**
   * The files a new answer goes to: the ones without, so what was said of the others stays, or all
   * of them once each has one.
   */
  takes: Asset[];
}

export function standingOf(files: readonly Asset[], key: Fact): Standing {
  const without = files.filter((a) => lacks(a, key));
  const said = new Set(files.filter((a) => !empty(a, key)).map((a) => a[key]));
  // It may be left unsaid (a share's facts, how a file was made), and then the rest do not speak for it.
  const unsaid = without.length ? [] : files.filter((a) => empty(a, key));
  return {
    value: said.size === 1 && !unsaid.length ? ([...said][0] ?? null) : null,
    differ: said.size > 1 || (said.size === 1 && unsaid.length > 0),
    missing: without.length,
    takes: without.length ? without : key === "origin" && unsaid.length ? unsaid : [...files],
  };
}

/**
 * What a file still needs before it is live: itself, and what its sentence holds. Its tags and its
 * description are never asked for, since its name often says as much.
 */
export function gapsOf(a: FileFacts): (Fact | "file")[] {
  return [...(a.mime ? [] : (["file"] as const)), ...FACTS.filter((key) => lacks(a, key))];
}

/**
 * What stands between drafts and live: the first word to answer in their sentence, and what else
 * they lack. A type belongs to a medium, so files of several media have no one word for it.
 */
export function readiness(drafts: readonly Asset[]) {
  const ready = drafts.filter((a) => !gapsOf(a).length);
  const gaps = new Set(drafts.flatMap(gapsOf));
  const mixed = new Set(drafts.map((a) => a.medium)).size > 1;
  const ask = FACTS.find((f) => gaps.has(f) && !(f === "kind" && mixed)) ?? null;
  return {
    ready,
    ask,
    wants: [
      ...(ask ? ["what the sentence asks for"] : []),
      ...(mixed && gaps.has("kind") ? ["a type"] : []),
      ...(gaps.has("file") ? ["the rest of its upload"] : []),
    ],
  };
}

/**
 * A file moved to another medium. A type belongs to its medium, so it is asked for again. The terms
 * every file starts on are not said of a community share, which others made and passed on.
 */
export const movedTo = (a: Asset, medium: string): FileChange => {
  const patch: FilePatch = { medium, kind: "" };
  if (medium === "community" && a.terms === DEFAULT_TERMS) patch.terms = "";
  if (medium !== "community" && isShare(a) && !a.terms.trim()) patch.terms = DEFAULT_TERMS;
  return { id: a.id, patch };
};

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The tags every one of the files has. */
export const sharedTags = (files: readonly Asset[], key: TagKey) =>
  (files[0]?.[key] ?? []).filter((t) => files.every((a) => a[key].some((x) => same(x, t))));

/** A detail every one of the files gives alike. */
export function sharedDetail(files: readonly Asset[], key: string): string {
  const said = new Set(files.map((a) => detailsOf(a)[key] ?? ""));
  return said.size === 1 ? ([...said][0] ?? "") : "";
}

export function detailsOf(a: Asset): Record<string, string> {
  const d = a.details;
  if (!d || typeof d !== "object" || Array.isArray(d)) return {};
  return Object.fromEntries(
    Object.entries(d).filter((e): e is [string, string] => typeof e[1] === "string"),
  );
}

/** Tags typed or chosen, added to each file that lacks them. */
export const adding = (files: readonly Asset[], key: TagKey, typed: string): FileChange[] =>
  files.flatMap((a) => {
    const next = terms([...a[key], typed].join(","));
    return next.length === a[key].length ? [] : [{ id: a.id, patch: { [key]: next } }];
  });

export const removing = (files: readonly Asset[], key: TagKey, tag: string): FileChange[] =>
  files.map((a) => ({ id: a.id, patch: { [key]: a[key].filter((t) => !same(t, tag)) } }));

export const detailing = (files: readonly Asset[], key: string, value: string): FileChange[] =>
  files.map((a) => {
    const { [key]: _was, ...rest } = detailsOf(a);
    return { id: a.id, patch: { details: value ? { ...rest, [key]: value } : rest } };
  });

/**
 * Each file's number in its album, read from the names of the files: of the numbers each name
 * holds, the one that differs most from file to file, so a year or a size in every name is no
 * number of theirs. Null for a name without it.
 */
export function placesOf(names: readonly string[]): Array<number | null> {
  const held = names.map((n) => (n.match(/\d+/g) ?? []).map(Number));
  const most = Math.max(0, ...held.map((h) => h.length));
  let best = 0;
  let differ = 0;
  for (let i = 0; i < most; i++) {
    const kinds = new Set(held.flatMap((h) => h[i] ?? [])).size;
    if (kinds > differ) [best, differ] = [i, kinds];
  }
  return held.map((h) => {
    const n = h[best];
    return n && n <= 9999 ? n : null;
  });
}

/** Whether a collection of this category can hold a file. */
export const fits = (a: Pick<Asset, "mime">, shelf: Shelf) => !a.mime || holds(shelf, a.mime);

/**
 * Files moved to a collection, each with the number its name gives it unless it has one. A
 * collection's files are of its category, but for the archives, which say where a thing is from.
 */
export function intoAlbum(
  files: readonly Asset[],
  album: { id: string; shelf: Shelf },
): FileChange[] {
  const places = placesOf(files.map((a) => a.filename));
  return files.map((a, i) => ({
    id: a.id,
    patch: {
      ...(album.shelf === "archives"
        ? { archival: true }
        : a.medium === album.shelf
          ? {}
          : movedTo(a, album.shelf).patch),
      album: album.id,
      place: a.place ?? places[i] ?? null,
    },
  }));
}

/** Files numbered 1 to 114 named by their chapters: "Chapter 1, The Key". None where one is not. */
export function byChapter(files: readonly Asset[], chapters: readonly string[]): FileChange[] {
  const named = files.map((a) => {
    const title = a.place ? chapters[a.place - 1] : undefined;
    return title ? { id: a.id, patch: { title: `Chapter ${a.place}, ${title}` } } : null;
  });
  return named.every((c) => c !== null)
    ? named.filter((c, i) => c.patch.title !== files[i]?.title)
    : [];
}

export type FillKey = keyof StudioFill;

/** What is offered for a file and still has room: what a person has said since stands. */
export function stillOpen(a: Asset, offered: StudioFill): StudioFill {
  const gaps = studioGaps(a);
  return Object.fromEntries(
    Object.entries(offered).filter(([key, v]) => gaps.includes(key as FillKey) && v?.length),
  );
}

/** What is offered for a file, kept as its own words and tags. */
export function keeping(a: Asset, offered: StudioFill): FileChange {
  const { title, description, kind, subjects, moods, uses, ...looks } = offered;
  return {
    id: a.id,
    patch: {
      ...(title ? { title } : {}),
      ...(description ? { description } : {}),
      ...(kind ? { kind } : {}),
      ...(subjects ? { subjects: terms(subjects.join(",")) } : {}),
      ...(moods ? { moods: terms(moods.join(",")) } : {}),
      ...(uses ? { uses: terms(uses.join(",")) } : {}),
      ...(Object.keys(looks).length ? { details: { ...detailsOf(a), ...looks } } : {}),
    },
  };
}

/** Whether there is enough left to fill to ask for it: a name that stands as it came may be right. */
export const fillable = (a: Asset) => readable(a) && studioGaps(a).some((key) => key !== "title");

/** The order offers are shown in, as the page shows what they become. */
export const FILL_ORDER: readonly FillKey[] = [
  "title",
  "kind",
  "description",
  ...STUDIO_LISTS,
  ...STUDIO_LOOK_KEYS,
];

/** The way back from changes: what each file said before of what they touch. */
export const before = (files: readonly Asset[], changes: readonly FileChange[]): FileChange[] =>
  changes.flatMap(({ id, patch }) => {
    const a = files.find((f) => f.id === id);
    if (!a) return [];
    return [
      {
        id,
        patch: Object.fromEntries(Object.keys(patch).map((k) => [k, a[k as keyof FilePatch]])),
      },
    ];
  });

export const readable = (a: Asset) => !!a.mime;
export const visual = (a: Asset) => studioSeen(a.mime);

/** The place among the featured set by hand, or none, and when it was featured. */
export interface FeaturedAt {
  place: number | null;
  at: string;
}
