"use client";

import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { cn, focusRing } from "./cn.ts";
import { HelpGlyph } from "./icons.tsx";
import { Popover } from "./popover.tsx";
import { VStack } from "./stack.tsx";
import { Text } from "./text.tsx";

/**
 * A glyph that explains itself on hover, keyboard focus or a tap: the explanation in a glance
 * beside it. `Help` is the question mark beside a label; `Hint` is any glyph that stands for a
 * state in a row (what the Library holds of a work), its words the tooltip.
 */
function Tip({
  label,
  glyph,
  className,
  children,
}: {
  /** What a screen reader hears for the glyph. */
  label: string;
  glyph: ReactNode;
  className?: string | undefined;
  /** The words, or a few lines of them set by the caller. */
  children: ReactNode;
}) {
  const anchor = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const id = useId();
  const [open, setOpen] = useState(false);
  const show = () => {
    clearTimeout(timer.current);
    setOpen(true);
  };
  const leave = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (document.activeElement !== anchor.current) setOpen(false);
    }, 150);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <>
      <button
        ref={anchor}
        type="button"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        className={cn(
          "inline-flex size-hit-xs shrink-0 items-center justify-center rounded-pill",
          focusRing,
          className,
        )}
        onMouseEnter={show}
        onMouseLeave={leave}
        onFocus={show}
        onBlur={() => setOpen(false)}
        onClick={show}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
      >
        {glyph}
      </button>
      <Popover anchor={anchor} open={open} id={id} role="tooltip" interactive className="glance">
        <VStack padding="sm" width="status" onMouseEnter={show} onMouseLeave={leave}>
          {typeof children === "string" ? (
            <Text font="subhead" className="whitespace-normal">
              {children}
            </Text>
          ) : (
            children
          )}
        </VStack>
      </Popover>
    </>
  );
}

/** A short explanation beside a label, shown on hover, keyboard focus or a tap. */
export function Help({ label, children }: { label: string; children: string }) {
  return (
    <Tip
      label={`About ${label.toLowerCase()}`}
      glyph={<HelpGlyph aria-hidden />}
      className="text-ink-3 hover:text-ink-1"
    >
      {children}
    </Tip>
  );
}

/**
 * A glyph standing for a state, with its words on hover, focus or a tap: a mark in a table's
 * control column that says what it means only when asked, as a question mark does. Words set as
 * more than one line (a state over what it means) pass `label`, what a screen reader hears.
 */
export function Hint({
  children,
  glyph,
  label,
  className,
}: {
  children: ReactNode;
  glyph: ReactNode;
  label?: string;
  className?: string;
}) {
  return (
    <Tip
      label={label ?? (typeof children === "string" ? children : "")}
      glyph={glyph}
      className={className}
    >
      {children}
    </Tip>
  );
}
