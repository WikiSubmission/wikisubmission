"use client";

import { topSheetBody } from "@ws/reader";
import { useLayoutEffect } from "react";
import { verseAt, verseInView } from "./verse-in-view";

/** The verse the reader was on as the layout changed, and how far down the screen it sat. */
let held: { chapter: number; verse: number; top: number } | null = null;

/** The suras on screen that keep their place, the page's and any a sheet over it reads. */
const shown = new Set<{ chapter: number; verses: number }>();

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

/**
 * Notes the verse in view in whichever sura on screen holds it: what the settings call before
 * they read the page again, since they are applied from menus that do not know the sura.
 */
export function holdShownPlace() {
  held = null;
  for (const sura of [...shown].reverse()) {
    holdPlace(sura.chapter, sura.verses);
    if (held) return;
  }
}

/**
 * Puts the verse the reader was on back where it sat, once the sura has arrived in its new layout.
 * `layout` names everything that lays the sura out (the mode, the languages, what each verse
 * shows), so a change to any of them keeps the place.
 */
export function KeepPlace({
  chapter,
  verses,
  layout,
}: {
  chapter: number;
  verses: number;
  layout: string;
}) {
  useLayoutEffect(() => {
    const sura = { chapter, verses };
    shown.add(sura);
    return () => {
      shown.delete(sura);
    };
  }, [chapter, verses]);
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
