import { type RefObject, useEffect, useState } from "react";
import { quranWork } from "../../lib/reader/work";
import { localStore } from "../../lib/storage";

/** A verse of a sura by its id, inside `root` only: the page and a sheet may share ids. */
export const verseAt = (root: ParentNode, chapter: number, verse: number) => {
  const id = quranWork.anchor(chapter, verse);
  return root === document
    ? document.getElementById(id)
    : root.querySelector<HTMLElement>(`[id="${CSS.escape(id)}"]`);
};

type Placed = Array<{ n: number; el: HTMLElement }>;

/** A sura's verses on the page, each found by its id, in order. */
function versesOf(chapter: number, count: number, root: ParentNode): Placed {
  const verses: Placed = [];
  for (let n = 1; n <= count; n++) {
    const el = verseAt(root, chapter, n);
    if (el) verses.push({ n, el });
  }
  return verses;
}

/**
 * The verse being read in a sura: the last one whose top has passed a line a third of the way
 * down the viewport, or the last verse once its scroller has reached its foot. The scroller is the
 * sheet the sura sits in, or the page. Each verse is found by its id, and only the measuring is
 * halved rather than walked, since measuring is what forces layout. Null when the sura is not on
 * screen. The sura selector's ring follows it; the mode switch keeps the reader on it.
 */
export function verseInView(
  chapter: number,
  count: number,
  root: ParentNode = document,
): { verse: number; el: HTMLElement } | null {
  return inViewAmong(versesOf(chapter, count, root));
}

function inViewAmong(verses: Placed): { verse: number; el: HTMLElement } | null {
  const head = verses[0];
  if (!head) return null;
  const scroller = head.el.closest<HTMLElement>("[data-sheet-body]");
  const atFoot = scroller
    ? scroller.scrollTop > 0 &&
      scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2
    : window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
  const last = verses.at(-1) ?? head;
  if (atFoot) return { verse: last.n, el: last.el };
  const line = window.innerHeight / 3;
  let lo = 0;
  let hi = verses.length - 1;
  let found = head;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const v = verses[mid];
    if (v && v.el.getBoundingClientRect().top <= line) {
      found = v;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return { verse: found.n, el: found.el };
}

/**
 * The verse of a sura holding the middle of the screen: the one whose box crosses the viewport's
 * middle line, found by halving as `verseInView` finds its own. Null where none does (the sura off
 * screen, a heading or a gap at the middle), so a passing glance at the space between is no verse.
 */
export function verseAtMiddle(
  chapter: number,
  count: number,
  root: ParentNode = document,
): number | null {
  const verses = versesOf(chapter, count, root);
  const line = window.innerHeight / 2;
  let lo = 0;
  let hi = verses.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const v = verses[mid];
    if (!v) break;
    const box = v.el.getBoundingClientRect();
    if (box.bottom < line) lo = mid + 1;
    else if (box.top > line) hi = mid - 1;
    else return box.height ? v.n : null;
  }
  return null;
}

/**
 * Where the reader is in the book, kept in the browser as the app keeps it (`ws.reader.lastVerse`
 * there): the sura and verse last in view, which the Quran's front offers to continue from.
 */
const LAST_VERSE_KEY = "ws.quran.lastVerse";

/**
 * Forgets the verse this browser carries on from, as clearing History's reading asks: the last
 * place read always falls in the span cleared, and on a shared browser it is the trail left.
 */
export function forgetLastVerse() {
  localStore.remove(LAST_VERSE_KEY);
}

/** The verse last read, as kept, or null before anything was read. */
export function lastVerseRead(): { chapter: number; verse: number } | null {
  return localStore.read(LAST_VERSE_KEY, (kept) => {
    const m = kept?.match(/^(\d+):(\d+)$/);
    return m ? { chapter: Number(m[1]), verse: Number(m[2]) } : null;
  });
}

/**
 * The verse in view in a sura, measured on any scroll, once a frame. See `verseInView`. The
 * verses are found once and found again only when the page has let them go (a mode laid out
 * anew), and the reader's place changes only when the verse does, so a scroll re-renders nothing
 * until a verse is passed. The first measure waits for the first frame, past the page's hydration.
 * `within` keeps it to the reader it is given (a sheet's sura over the page's, where the same verse
 * ids stand twice and the page's come first); without it, the page.
 */
export function useVerseInView(
  chapter: number | null,
  count: number,
  within?: RefObject<HTMLElement | null>,
) {
  const [reading, setReading] = useState<{ chapter: number; verse: number } | null>(null);
  useEffect(() => {
    if (chapter === null) return;
    let frame = 0;
    let kept = "";
    let verses: Placed = [];
    const measure = () => {
      frame = 0;
      if (!verses[0]?.el.isConnected || !verses.at(-1)?.el.isConnected)
        verses = versesOf(chapter, count, within?.current ?? document);
      const at = inViewAmong(verses);
      if (!at) return;
      const place = `${chapter}:${at.verse}`;
      if (place === kept) return;
      kept = place;
      setReading({ chapter, verse: at.verse });
      // Storage refused (private browsing, a full quota): the place is not kept, nothing else changes.
      localStore.write(LAST_VERSE_KEY, place);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    frame = requestAnimationFrame(measure);
    // Scroll events do not bubble; capturing them at the document hears the sheet's as well.
    document.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onScroll);
    };
  }, [chapter, count, within]);
  // A verse measured in another sura is not this sura's.
  return reading && reading.chapter === chapter ? reading.verse : null;
}
