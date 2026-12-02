import type { Row } from "@ws/db";
import { SLUG } from "@ws/db/contract";

/**
 * Bookmarks: what a reader keeps to come back to, each a kind and a reference in the site's own
 * address for the thing. Signed in, they live in `bookmarks` and are written through
 * `set_bookmark` and `remove_bookmark`; a guest keeps them in this browser in the same shape, and
 * they go up to the account on sign-in. See docs/Features/bookmarks.md.
 */

export const BOOKMARK_KINDS = ["verse", "chapter", "appendix", "work"] as const;
export type BookmarkKind = (typeof BOOKMARK_KINDS)[number];

/** A bookmark as the table keeps it, and as a guest's browser keeps it. */
export type Bookmark = Pick<Row<"bookmarks">, "ref" | "note" | "tags" | "created_at"> & {
  kind: BookmarkKind;
};

/** What a bookmark points at, without its note or date. */
export interface BookmarkTarget {
  kind: BookmarkKind;
  ref: string;
}

/** Where a guest's bookmarks are kept in this browser until they sign in. */
export const BOOKMARKS_KEY = "ws.bookmarks.guest";
/** The most a note holds, as the table's check has it. */
export const BOOKMARK_NOTE_LIMIT = 2000;
/** The most tags a bookmark holds, and the longest a tag is, as the table's check has them. */
export const BOOKMARK_TAG_LIMIT = 10;
export const BOOKMARK_TAG_LENGTH = 40;

const NUMBER = /^[1-9][0-9]{0,2}$/;
const sura = (s: string) => NUMBER.test(s) && Number(s) <= 114;

/** Whether a reference is one the table takes for its kind; the same rule as its check. */
export function isBookmarkRef(kind: BookmarkKind, ref: string): boolean {
  switch (kind) {
    case "verse": {
      const [chapter = "", verse = "", ...rest] = ref.split(":");
      return rest.length === 0 && sura(chapter) && NUMBER.test(verse);
    }
    case "chapter":
      return sura(ref);
    case "appendix":
      return NUMBER.test(ref);
    case "work":
      return ref.length <= 200 && SLUG.test(ref);
  }
}

const isKind = (k: unknown): k is BookmarkKind =>
  typeof k === "string" && (BOOKMARK_KINDS as readonly string[]).includes(k);

/** Two bookmarks are one when they point at the same thing. */
export const sameTarget = (a: BookmarkTarget, b: BookmarkTarget) =>
  a.kind === b.kind && a.ref === b.ref;

/**
 * Tags as typed, made into ones the table holds, as `set_bookmark` tidies them: each single spaced
 * and trimmed, the empty ones and a second spelling (by case) dropped, in the order given. Where
 * the table would refuse, a tag is cut to the longest it holds and the list to the most, so a
 * guest's or the old app's never keep a bookmark from going up.
 */
export function tidyTags(tags: readonly unknown[]): string[] {
  const kept: string[] = [];
  for (const raw of tags) {
    if (typeof raw !== "string") continue;
    const tag = raw.replace(/\s+/g, " ").trim().slice(0, BOOKMARK_TAG_LENGTH).trim();
    if (tag && !kept.some((k) => k.toLowerCase() === tag.toLowerCase())) kept.push(tag);
  }
  return kept.slice(0, BOOKMARK_TAG_LIMIT);
}

/** Every tag the bookmarks are filed under, A to Z, with how many each holds. */
export function bookmarkTags(list: readonly Bookmark[]): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const b of list) for (const t of b.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => a.tag.localeCompare(b.tag, undefined, { sensitivity: "base" }));
}

/** The latest kept first, as every list of them reads. */
export const newestFirst = (list: readonly Bookmark[]) =>
  [...list].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

/**
 * A guest's bookmarks as this browser kept them: anything malformed, a reference the table would
 * refuse, or a second copy of one is left out, so what goes up on sign-in is what the table takes.
 */
export function parseBookmarks(raw: string | null): Bookmark[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const kept: Bookmark[] = [];
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const { kind, ref, note, tags, created_at } = item as Record<string, unknown>;
    if (!isKind(kind) || typeof ref !== "string" || !isBookmarkRef(kind, ref)) continue;
    const at = typeof created_at === "string" ? Date.parse(created_at) : Number.NaN;
    if (Number.isNaN(at)) continue;
    // A note is cut to what the table holds, so one too long never keeps the rest from going up.
    const b = {
      kind,
      ref,
      note: typeof note === "string" ? note.slice(0, BOOKMARK_NOTE_LIMIT) : "",
      tags: Array.isArray(tags) ? tidyTags(tags) : [],
      created_at,
    };
    if (!kept.some((k) => sameTarget(k, b))) kept.push(b as Bookmark);
  }
  return newestFirst(kept);
}

/** A verse as a bookmark points at it, by its key: "2:255". */
export const verseBookmark = (chapter: number, verse: number): BookmarkTarget => ({
  kind: "verse",
  ref: `${chapter}:${verse}`,
});
