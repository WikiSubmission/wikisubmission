"use client";

import { type ComponentProps, useRef } from "react";
import { cn } from "./cn.ts";
import { useScrollEdges } from "./scroll-edges.ts";

/**
 * A row that scrolls sideways without a bar, fading at whichever edge more lies past: a row of
 * chips, a row of suggestions. A row that fits shows no fade, so nothing is cut short and nothing
 * fades for no reason; one that outgrows its width as chips arrive starts to fade then. It moves
 * sideways alone: the glass of its controls is drawn on canvases taller than they are, which a row
 * that scrolls both ways would let a finger drag into view. Give it a role and a label when it
 * groups choices.
 */
export function Rail({ className, children, ...rest }: ComponentProps<"div">) {
  const ref = useRef<HTMLDivElement>(null);
  const { before, after } = useScrollEdges(ref);
  const fade = [before && "start", after && "end"].filter(Boolean).join(" ");
  return (
    <div
      ref={ref}
      data-fade={fade || undefined}
      className={cn(
        "rail scroll-quiet flex min-w-0 items-center overflow-x-auto overflow-y-hidden",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}
