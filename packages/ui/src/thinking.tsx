"use client";

import { type CSSProperties, useEffect, useState } from "react";
import { cn } from "./cn.ts";
import { UI_COPY } from "./copy.ts";
import { star } from "./geometry.tsx";
import { shuffle } from "./random.ts";
import type { ControlSize } from "./size.ts";

/** The star, drawn once at module load. */
const PATH = star(12, 12, 10.5);

export interface ThinkingStarProps {
  /** What a screen reader hears, once. The messages are for the eye. */
  label?: string;
  /** `regular` fills a glyph's slot (a button, the dock); `large` holds the middle of a surface. */
  size?: Exclude<ControlSize, "small">;
  /**
   * Said beside the star, a new one each time the line lets go, for a wait long enough to need
   * company: an answer being written. A page loads quickly enough to leave the star alone.
   */
  messages?: readonly string[];
  /**
   * How many passes the star makes alone before the first message: a wait that ends soon is
   * only the star, and the words come in once it runs on. Under Reduce Motion, where the star
   * stands still, the message shows at once.
   */
  quiet?: number;
  /**
   * Said in place of `messages` once the star has passed `long` times, so a long wait reads as
   * still going rather than stuck.
   */
  later?: readonly string[];
  long?: number;
  /**
   * Off where a status region that stays on the page already says the wait (the reader's dock, a
   * sheet's frame). A region that mounts with each wait, as the star's own does, some screen
   * readers never hear, so the star speaks for itself only where nothing steadier is there.
   */
  announce?: boolean;
  className?: string;
}

/**
 * Waiting, everywhere it happens: the nineteen-pointed star traces its one line point to point,
 * the way it was made, then lets go from where it began, and draws again. Ink, not the accent:
 * waiting is not an action. A message types itself in, letter by letter out of a blur, while the
 * line draws, and fades as the line lets go, so the words keep the star's time, after `quiet`
 * passes of the star alone. The messages come in a random order, each once before any repeats,
 * never the same twice running. They are picked
 * on the client, so pass them only where the star first renders there (a wait begun by the
 * reader), not in markup the server sends. Still, it is the finished star and one message.
 */
export function ThinkingStar({
  label = UI_COPY.loading,
  size = "regular",
  messages,
  quiet = 0,
  later,
  long = 8,
  announce = true,
  className,
}: ThinkingStarProps) {
  const [deck, setDeck] = useState(() => shuffle(messages?.length ?? 0));
  const [at, setAt] = useState(0);
  const [passes, setPasses] = useState(0);
  // A still star makes no passes, so it says its first message at once.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPasses(quiet);
  }, [quiet]);
  const next = () => {
    setPasses((n) => n + 1);
    // The first message stands for the first pass that speaks.
    if (passes < quiet) return;
    if (deck.length < 2) return;
    if (at + 1 < deck.length) return setAt(at + 1);
    // A new round, never opening on the line that just closed the last.
    let fresh = shuffle(deck.length);
    while (fresh[0] === deck[at]) fresh = shuffle(deck.length);
    setDeck(fresh);
    setAt(0);
  };
  const message =
    passes < quiet
      ? undefined
      : later?.length && passes >= long
        ? later[(passes - long) % later.length]
        : messages?.[deck[at] ?? 0];
  // The label is the region's content, not a name on it: a live region announces what it holds.
  return (
    <span
      role={announce ? "status" : undefined}
      className={cn("thinking", size === "large" ? "thinking-lg" : "thinking-sm", className)}
    >
      {announce ? <span className="sr-only">{label}</span> : null}
      <svg
        aria-hidden
        className="thinking-star"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
      >
        <path d={PATH} pathLength={1} onAnimationIteration={next} />
      </svg>
      {message ? (
        <span
          key={`${deck.join()}:${at}:${passes}`}
          aria-hidden
          className="thinking-message text-body"
        >
          {Array.from(message, (ch, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a letter's place is its identity here
            <span key={i} className="thinking-letter" style={{ "--i": i } as CSSProperties}>
              {ch}
            </span>
          ))}
        </span>
      ) : null}
    </span>
  );
}
