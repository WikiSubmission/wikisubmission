"use client";

import { type ReactNode, useEffect, useRef } from "react";

/** How long the page settles (its first paint, a landing's scroll) before any card is drawn. */
const SETTLE_MS = 600;
/** Time left in an idle moment below which the next cards wait for the next one. */
const SPARE_MS = 4;
/** The most a pass spends, whatever the browser offers: a frame's worth, so a scroll never waits. */
const PASS_MS = 8;
/** How long after the reader last scrolled the cards wait, so drawing never competes with it. */
const STILL_MS = 150;

type Idle = (run: (deadline: { timeRemaining: () => number }) => void) => number;
/**
 * An idle moment, held to PASS_MS. Safari has no idle callback; a short timer stands in, and the
 * pass's own clock says when its time is up, since a fixed answer would never run out.
 */
const whenIdle: Idle =
  typeof window !== "undefined" && "requestIdleCallback" in window
    ? (run) =>
        window.requestIdleCallback(
          (idle) => {
            const end = performance.now() + PASS_MS;
            run({ timeRemaining: () => Math.min(idle.timeRemaining(), end - performance.now()) });
          },
          { timeout: 200 },
        )
    : (run) =>
        window.setTimeout(() => {
          const end = performance.now() + PASS_MS;
          run({ timeRemaining: () => end - performance.now() });
        }, 32);

/** The element that scrolls the cards: the sheet's body, or the page. */
function scrollerOf(el: Element): Element {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const y = getComputedStyle(p).overflowY;
    if ((y === "auto" || y === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return document.scrollingElement ?? document.documentElement;
}

/**
 * The word cards of a long sura, measured ahead of the reader. A word card out of view waits to
 * be drawn (`content-visibility`, styles.css) with a guess at its height, so a page opens quickly;
 * left at that, the page changes height under the reader as each guess gives way to the card's
 * real height. Once the page has settled, the cards are drawn a few at a time in idle moments
 * while the reader is not scrolling (`data-drawing`), the ones below the reader first, then those
 * above, nearest first, and let go two frames later: the browser keeps the height it saw
 * (`contain-intrinsic-size: auto`), so the card is skipped again out of view at its true height,
 * and a change across the page (a sheet raised over it) still touches only the cards in view. A
 * card above the reader that grows or shrinks would move the text under them, so the scroll is
 * moved by the same amount and the verse in view stays where it was; Chrome anchors the scroll
 * itself, Safari does not. A batch is laid out once,
 * whatever its size, since each layout forced reaches the whole page: one a card had cost a long
 * sura most of a second, and in Safari, whose stand-in clock never ran out, the whole sura in one
 * pass. The batch grows or shrinks to fit the time the last one took.
 */
export function WarmCards({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = box.current;
    if (!root) return;
    let stopped = false;
    let handle = 0;
    let resume = 0;
    let unlisten = () => {};
    const start = window.setTimeout(() => {
      const scroller = scrollerOf(root);
      const top = () =>
        scroller === document.scrollingElement ? 0 : scroller.getBoundingClientRect().top;
      // Only the cards that wait to be drawn: a verse card without words is always drawn.
      const cards = [...root.querySelectorAll<HTMLElement>(".verse-card[data-words]")];
      if (!cards.length) return;
      const view = top();
      const first = cards.findIndex((c) => c.getBoundingClientRect().bottom > view);
      const at = first < 0 ? cards.length : first;
      // Below the reader in order, then above, nearest first.
      const queue = [...cards.slice(at), ...cards.slice(0, at).reverse()];
      const above = new Set(cards.slice(0, at));
      // The first card in view, found from where it was last, since the reader moves little
      // between passes.
      let near = Math.min(at, cards.length - 1);
      const inView = () => {
        const edge = top();
        const below = (i: number) =>
          (cards[i] as HTMLElement).getBoundingClientRect().bottom > edge;
        while (near > 0 && below(near - 1)) near--;
        while (near < cards.length - 1 && !below(near)) near++;
        return cards[near];
      };
      // Let go once the browser has seen the cards' heights, which it notes at the next frame.
      const release = (drawn: HTMLElement[]) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            for (const card of drawn) delete card.dataset.drawing;
          }),
        );
      let scrolled = 0;
      const onScroll = () => {
        scrolled = performance.now();
      };
      scroller.addEventListener("scroll", onScroll, { passive: true });
      if (scroller === document.scrollingElement)
        window.addEventListener("scroll", onScroll, { passive: true });
      unlisten = () => {
        scroller.removeEventListener("scroll", onScroll);
        window.removeEventListener("scroll", onScroll);
      };
      // Cards a batch draws, learned from how long the last one took.
      let batch = 4;
      // What the scroll has yet to take back of the cards' shifts, below a whole pixel.
      let owed = 0;
      const pass = (deadline: { timeRemaining: () => number }) => {
        if (stopped) return;
        const wait = STILL_MS - (performance.now() - scrolled);
        if (wait > 0) {
          resume = window.setTimeout(() => {
            handle = whenIdle(pass);
          }, wait);
          return;
        }
        const drawn: HTMLElement[] = [];
        while (queue.length && deadline.timeRemaining() > SPARE_MS) {
          const began = performance.now();
          // A batch keeps to one side of where the reader stood as the page settled, in the order above.
          const upward = above.has(queue[0] as HTMLElement);
          const cards: HTMLElement[] = [];
          while (
            cards.length < batch &&
            queue.length &&
            above.has(queue[0] as HTMLElement) === upward
          )
            cards.push(queue.shift() as HTMLElement);
          drawn.push(...cards);
          // The first card in view, where it stands before and after, for every batch: which cards
          // are above the reader is known only now, since they may have scrolled past those drawn
          // since the page settled. The difference is how far the cards drawn moved it, which the
          // scroll takes back. Measuring lays the batch out now rather than at the next frame, so
          // a pass keeps to its time.
          const anchor = inView();
          const before = anchor?.getBoundingClientRect().top ?? 0;
          for (const card of cards) card.dataset.drawing = "";
          owed += (anchor?.getBoundingClientRect().top ?? 0) - before;
          // Safari keeps the scroll to whole pixels and drops the rest of a shift, which over a
          // long sura added up to a page creeping up on its own; the rest waits for the next.
          const whole = Math.trunc(owed);
          if (whole) {
            const was = scroller.scrollTop;
            scroller.scrollTop = was + whole;
            owed -= scroller.scrollTop - was;
          }
          const took = performance.now() - began;
          batch = Math.max(
            1,
            Math.min(32, Math.round((cards.length * (PASS_MS / 2)) / Math.max(took, 0.5))),
          );
        }
        if (drawn.length) release(drawn);
        if (queue.length) handle = whenIdle(pass);
        else unlisten();
      };
      handle = whenIdle(pass);
    }, SETTLE_MS);
    return () => {
      stopped = true;
      window.clearTimeout(start);
      if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(handle);
      else window.clearTimeout(handle);
      window.clearTimeout(resume);
      unlisten();
    };
  }, []);
  return (
    <div ref={box} className="contents">
      {children}
    </div>
  );
}
