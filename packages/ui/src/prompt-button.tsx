import type { ComponentProps, ElementType, ReactNode } from "react";
import { cn, focusRing } from "./cn.ts";
import { ArrowGlyph } from "./icons.tsx";
import { LinkElement } from "./link.tsx";
import { LiquidGlass } from "./liquid-glass.tsx";

export type PromptButtonProps<T extends ElementType = "button"> = {
  /** The link element, where it is not the router's link; a button unless an `href` is given. */
  as?: T;
  href?: string;
  /** What the composer is for, at the leading end in the accent: the sparkle for the chat. */
  glyph: ReactNode;
  /** The prompt, as the composer's field shows it: "Ask anything". */
  children: ReactNode;
  className?: string;
} & Omit<ComponentProps<T>, "as" | "children" | "className">;

/**
 * The way into a composer, drawn as the composer it opens: a tall capsule of the glossed glass, so
 * it stands off the band as well as the page, the glyph in the accent, the prompt in the second
 * ink, and the send button in the tinted glass at the trailing end. It stands above a set of tiles
 * as the one action that leads, so it reads as a place to type rather than one more tile. Hover
 * turns its hairline to the accent, as a field's turns on focus; it never scales.
 */
export function PromptButton<T extends ElementType = "button">({
  as,
  href,
  glyph,
  children,
  className,
  ...rest
}: PromptButtonProps<T>) {
  const Tag = (as ?? (href ? LinkElement : "button")) as ElementType;
  return (
    <Tag
      {...(href ? { href } : { type: "button" })}
      className={cn(
        "glass flex h-hit-lg w-full items-center gap-sm rounded-pill ps-md pe-xs text-start transition-colors duration-snap hover:border-accent",
        focusRing,
        className,
      )}
      {...rest}
    >
      <LiquidGlass kind="surface" />
      <span aria-hidden className="flex shrink-0 text-accent">
        {glyph}
      </span>
      <span className="text-body min-w-0 flex-1 truncate text-ink-2">{children}</span>
      <span
        aria-hidden
        className="glass-tinted flex size-hit-sm shrink-0 items-center justify-center rounded-pill"
      >
        <LiquidGlass kind="still" />
        <ArrowGlyph className="-rotate-90" />
      </span>
    </Tag>
  );
}
