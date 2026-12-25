import type { SearchSuggestion } from "../../lib/search/types.ts";

/** A live file or a collection as Studio's search looks through it. */
export interface StudioEntry {
  id: string;
  href: string;
  /** The collection it is part of. */
  album: string | null;
  title: string;
  medium: string;
  /** The category it stands in: a file's medium, a collection's own. */
  shelf: string;
  archival: boolean;
  /** What it is, in a word or two. */
  type: string;
  /** What else finds it: whom it is credited to and all it is filed under. */
  words: string;
  /** A recitation's sura: it is reached through its collection and never found by itself. */
  within?: boolean;
}

const MOST = 8;
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const GLYPH: Record<string, SearchSuggestion["kind"]> = {
  footage: "footage",
  photo: "picture",
  graphic: "picture",
  album: "picture",
  music: "track",
  sound: "track",
};

/** The files whose title, type or tags hold each word, those named by it first; with none, the newest. */
export function matchStudio(entries: readonly StudioEntry[], query: string): SearchSuggestion[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const all = (text: string) => words.every((w) => plain(text).includes(w));
  const found = entries.filter((e) => !e.within && all(`${e.title} ${e.type} ${e.words}`));
  return [...found.filter((e) => all(e.title)), ...found.filter((e) => !all(e.title))]
    .slice(0, MOST)
    .map((e) => ({
      id: e.id,
      label: e.title,
      meta: e.type,
      kind: GLYPH[e.medium] ?? "document",
      href: e.href,
    }));
}
