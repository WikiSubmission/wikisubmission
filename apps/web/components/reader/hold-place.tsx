"use client";

import { topSheetBody } from "@ws/reader";
import { useLayoutEffect } from "react";
import { verseAt, verseInView } from "./verse-in-view";

/** The verse the reader was on as the layout changed, and how far down the screen it sat. */
let held: { chapter: number; verse: number; top: number } | null = null;

/*
 * A mode is switched in the sheet on top, and the sura it lays out again is there too. The verse
 * is looked for in that sheet alone: a sura's sheet over a results page shares its verses' ids
 * with the results beneath.
 */
const scope = () => topSheetBody() ?? document;

/** Notes the verse in view and where it sits, for the layout that comes next to put it back. */
export function holdPlace(chapter: number, verses: number) {
  const at = verseInView(chapter, verses, scope());
  held = at ? { chapter, verse: at.verse, top: at.el.getBoundingClientRect().top } : null;
}

/** Puts the verse the reader was on back where it sat, once the sura has arrived in its new layout. */
export function KeepPlace({ chapter, layout }: { chapter: number; layout: string }) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: the layout is what changes the page
  useLayoutEffect(() => {
    const was = held;
    if (!was || was.chapter !== chapter) return;
    held = null;
    const el = verseAt(scope(), chapter, was.verse);
    if (!el) return;
    const shift = el.getBoundingClientRect().top - was.top;
    const scroller = el.closest<HTMLElement>("[data-sheet-body]");
    if (scroller) scroller.scrollTop += shift;
    else window.scrollBy(0, shift);
  }, [chapter, layout]);
  return null;
}
