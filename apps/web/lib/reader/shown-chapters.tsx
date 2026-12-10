"use client";

import { createContext, useContext, useMemo } from "react";
import type { ChapterSummary, ReaderState } from "./href";

/**
 * The suras in the reader's language, as the page on screen registered them with the frame. The
 * front page beneath every Quran route is drawn once, in English, since it outlives the routes and
 * cannot read their address; this is how its titles follow the language the reader chose.
 */
export const ShownChapters = createContext<readonly ChapterSummary[] | null>(null);

/**
 * The reader's settings, as the page on screen registered them with the frame, for the front page
 * beneath every route, which is drawn once in the plain state and cannot read their address.
 */
export const ShownState = createContext<ReaderState | null>(null);

/** The reader's settings where the frame knows them, else none. */
export const useShownState = () => useContext(ShownState);

/** The suras given, each titled in the reader's language where the frame knows it. */
export function useShownChapters<T extends ChapterSummary>(given: readonly T[]): T[] {
  const shown = useContext(ShownChapters);
  return useMemo(() => {
    if (!shown) return [...given];
    const titles = new Map(shown.map((c) => [c.number, c.title]));
    return given.map((c) => ({ ...c, title: titles.get(c.number) ?? c.title }));
  }, [given, shown]);
}
