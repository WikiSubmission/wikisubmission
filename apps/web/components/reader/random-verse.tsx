"use client";

import { ButtonLink, GiftGlyph } from "@ws/ui";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { plainState, verseHref } from "../../lib/reader/href";

interface Pick {
  chapter: number;
  verse: number;
}

/** Any verse of the book, each as likely as any other, so a long sura is found as often as it holds verses. */
function pickVerse(chapters: Array<{ number: number; verses: number }>): Pick {
  const total = chapters.reduce((n, c) => n + c.verses, 0);
  let at = Math.floor(Math.random() * total);
  for (const c of chapters) {
    if (at < c.verses) return { chapter: c.number, verse: at + 1 };
    at -= c.verses;
  }
  return { chapter: 1, verse: 1 };
}

/**
 * Random verse, a button under the suras beside Bookmarks, with a wrapped box before its name,
 * since which verse it opens is the surprise. The page is the same for every reader, so the verse
 * is chosen in the browser once it has loaded and held ready; a press opens it, and the next is
 * chosen only once the sheet has risen over the page and covers the button, so the link never
 * changes under the reader's finger. Before the first pick it opens the first verse.
 */
export function RandomVerseButton({
  title,
  chapters,
}: {
  title: string;
  chapters: Array<{ number: number; verses: number }>;
}) {
  const [pick, setPick] = useState<Pick | null>(null);
  const reroll = useCallback(() => {
    if (chapters.length) setPick(pickVerse(chapters));
  }, [chapters]);
  // The first pick, once the page has loaded; the chapters it picks from do not change after.
  useEffect(reroll, [reroll]);
  // After a press, the next pick waits for the address to change: the sheet is up and covers the button.
  const pressed = useRef(false);
  const path = usePathname();
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the address changes
  useEffect(() => {
    if (!pressed.current) return;
    pressed.current = false;
    reroll();
  }, [path, reroll]);
  return (
    // Its own width in a row of pills that scrolls, never squeezed.
    <ButtonLink
      variant="glass"
      className="shrink-0"
      href={verseHref(plainState, pick?.chapter ?? 1, pick?.verse ?? 1)}
      onClick={() => {
        pressed.current = true;
      }}
    >
      <GiftGlyph aria-hidden />
      {title}
    </ButtonLink>
  );
}
