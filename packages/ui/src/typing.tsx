import type { CSSProperties } from "react";
import { cn } from "./cn.ts";

export interface TypingIndicatorProps {
  /** What a screen reader hears, once. The dots are for the eye. */
  label: string;
  /**
   * Off where a status region that stays on the page already says the wait (the reader's dock).
   * A region that mounts with each wait some screen readers never hear, so the indicator speaks
   * for itself only where nothing steadier is there, as `ThinkingStar` does.
   */
  announce?: boolean;
  className?: string;
}

/**
 * A reply on its way, as Messages shows one being typed: three dots in a bubble on the leading
 * side, on the fill the reader's own message stands on and a line of it tall, each dot rising and
 * brightening in turn. Ink, not the accent: waiting is not an action. Still under Reduce Motion.
 * The app's `TypingIndicator` draws the same.
 */
export function TypingIndicator({ label, announce = true, className }: TypingIndicatorProps) {
  return (
    <span role={announce ? "status" : undefined} className={cn("typing", className)}>
      {announce ? <span className="sr-only">{label}</span> : null}
      <span aria-hidden className="typing-dots">
        {[0, 1, 2].map((i) => (
          <span key={i} className="typing-dot" style={{ "--i": i } as CSSProperties} />
        ))}
      </span>
    </span>
  );
}
