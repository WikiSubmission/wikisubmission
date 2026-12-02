"use client";

import { type RefObject, useEffect, useState } from "react";
import { useMusic } from "../music/music";
import { useRecitation } from "../reader/recitation";
import { verseAtMiddle, verseInView } from "../reader/verse-in-view";
import { useNoteVerse, useReadingVisit } from "./history";

/**
 * A sura held as read while it is on screen (the reader's page, or a sura's sheet): how far is the
 * furthest verse read, its recitation playing counts as listening, a verse held in the middle of
 * the screen a while is a visit of its own, and the verse it `landed` on (a link, a search, a
 * bookmark, History) is kept as looked at.
 */
export function SuraVisit({
  chapter,
  verses,
  landed = null,
}: {
  chapter: number;
  verses: number;
  landed?: number | null;
}) {
  const recitation = useRecitation();
  const noteVerse = useNoteVerse();
  useEffect(() => {
    if (landed !== null && landed > 0) noteVerse(chapter, landed);
  }, [noteVerse, chapter, landed]);
  useReadingVisit(
    { kind: "chapter", ref: String(chapter) },
    {
      listening: recitation?.current?.chapter === chapter && !recitation.paused,
      focus: () => verseAtMiddle(chapter, verses),
      measure: () => {
        const at = verseInView(chapter, verses);
        return at && verses ? { progress: at.verse / verses, reached: String(at.verse) } : null;
      },
    },
  );
  return null;
}

/**
 * A verse's own sheet, held as read while it is up, and kept as looked at the moment it opens; its
 * recitation playing is listening.
 */
export function useVerseVisit(chapter: number, verse: number, shown: boolean) {
  const recitation = useRecitation();
  const noteVerse = useNoteVerse();
  useEffect(() => {
    if (shown) noteVerse(chapter, verse);
  }, [noteVerse, chapter, verse, shown]);
  useReadingVisit(shown ? { kind: "verse", ref: `${chapter}:${verse}` } : null, {
    listening:
      recitation?.current?.chapter === chapter &&
      recitation.current.verse === verse &&
      !recitation.paused,
  });
}

/** How far through `el` the screen has reached: its share above the screen's foot. */
const reachOf = (el: HTMLElement | null) => {
  if (!el) return null;
  const box = el.getBoundingClientRect();
  if (!box.height) return null;
  return { progress: Math.min(1, Math.max(0, (window.innerHeight - box.top) / box.height)) };
};

/**
 * The block a reader stands in: the last of the text's blocks (`block-<position>`, as a search
 * result lands on them) whose top has passed a quarter of the way down the screen, where the bar
 * leaves the reading line. Null where the text has no numbered blocks.
 */
const blockOf = (el: HTMLElement | null) => {
  if (!el) return null;
  let at: string | null = null;
  for (const block of el.querySelectorAll<HTMLElement>("[id^='block-']")) {
    const position = /^block-(\d{1,5})$/.exec(block.id)?.[1];
    if (position === undefined) continue;
    if (at !== null && block.getBoundingClientRect().top > window.innerHeight / 4) break;
    at = position;
  }
  return at;
};

/**
 * The introduction or an appendix held as read while it is on screen: how far is its text's share
 * above the screen's foot, and the block the reader stands in (`block:12`), where its row opens
 * again. `within` is the sheet holding it; without one, the page's text.
 */
export function DocumentVisit({
  number,
  within,
}: {
  /** The appendix, or 0 for the introduction. */
  number: number;
  within?: RefObject<HTMLElement | null>;
}) {
  useReadingVisit(
    number === 0
      ? { kind: "introduction", ref: "introduction" }
      : { kind: "appendix", ref: String(number) },
    {
      measure: () => {
        const text = within?.current ?? document.querySelector<HTMLElement>("[data-document-text]");
        const reach = reachOf(text);
        const block = blockOf(text);
        return reach && block !== null ? { ...reach, reached: `block:${block}` } : reach;
      },
    },
  );
  return null;
}

/** A whole number the address names under `key`, as the work's page reads it; null for none. */
const numberIn = (q: URLSearchParams, key: string) => {
  const v = q.get(key);
  return v && /^\d{1,7}$/.test(v) ? Number(v) : null;
};

/**
 * Where a reader stands in a work that is read rather than played, from the address as it is now
 * (the PDF viewer writes the page it shows as it scrolls): the page of a PDF (`page:34`, its share
 * of the pages the viewer laid out), a long work's page (`at:` its first part, or `part:` a
 * citation's), or a page of a text read here (`text:3`). `pages` is the page of the text on
 * screen and how many there are, which the work's page knows and the address does not.
 */
function placeOf(pages: { page: number; of: number } | undefined) {
  const q = new URLSearchParams(window.location.search);
  const pdf = numberIn(q, "page");
  if (pdf) {
    const of = document.querySelectorAll(".pdf-pages [data-page]").length;
    return { reached: `page:${pdf}`, ...(of >= pdf ? { progress: pdf / of } : {}) };
  }
  // Through the pages before this one, and this one's share above the screen's foot.
  const read = reachOf(document.getElementById("work-text"))?.progress ?? 0;
  const share =
    pages && pages.of > 0 ? { progress: Math.min(1, (pages.page - 1 + read) / pages.of) } : {};
  const at = numberIn(q, "at");
  if (at !== null) return { reached: `at:${at}`, ...share };
  const part = numberIn(q, "part");
  if (part !== null) return { reached: `part:${part}`, ...share };
  const text = numberIn(q, "text") ?? (pages ? pages.page : null);
  return text ? { reached: `text:${text}`, ...share } : null;
}

/**
 * A Library work held as read while its page is open: its recording playing is listening, and how
 * far is the recording's moment (`t:`) or, read rather than played, the place its address names
 * (`placeOf`). A recording plays in the site's one player, whose element is not on the page, so
 * the player is asked first, and only while what it holds is this work: one playing over another
 * work's page is not this one's.
 */
export function WorkVisit({
  slug,
  pages,
}: {
  slug: string;
  /** The page of the work's text on screen and how many there are, where it is read here. */
  pages?: { page: number; of: number } | undefined;
}) {
  const music = useMusic();
  const held = music?.current?.work?.slug === slug;
  const [playing, setPlaying] = useState(false);
  // A recording's play and pause do not bubble: caught on their way down to it.
  useEffect(() => {
    const on = (e: Event) => {
      if (e.target instanceof HTMLMediaElement) setPlaying(!e.target.paused);
    };
    for (const name of ["play", "pause", "ended"]) document.addEventListener(name, on, true);
    return () => {
      for (const name of ["play", "pause", "ended"]) document.removeEventListener(name, on, true);
    };
  }, []);
  useReadingVisit(
    { kind: "work", ref: slug },
    {
      listening: held ? !music?.paused : playing,
      measure: () => {
        if (held && music) {
          const { time, length } = music.position();
          if (length && time > 0)
            return { progress: time / length, reached: `t:${Math.floor(time)}` };
        }
        const media = document.querySelector<HTMLMediaElement>("audio, video");
        if (media?.duration && media.currentTime > 0)
          return {
            progress: media.currentTime / media.duration,
            reached: `t:${Math.floor(media.currentTime)}`,
          };
        return placeOf(pages);
      },
    },
  );
  return null;
}
