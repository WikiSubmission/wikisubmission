"use client";

import { ChevronGlyph, cn, focusRing, Text, VStack } from "@ws/ui";
import { type ReactNode, useState } from "react";
import "./fold.css";

/**
 * A title that opens what it holds beneath it, on the same surface: the title free to wrap at the
 * leading edge with a chevron after its last word, pointing on while folded and turned down once
 * open; the chevron is tied to the last word, so it never wraps to a line of its own. What it
 * holds is in the markup folded as well, so the opening is one settle of its height rather than a
 * jump of everything around it. The deck's deeper questions (in the accent) and the study sheets'
 * sections (in the first ink, under a heading) are folds. Pass `open` and `onToggle` to keep the
 * state outside, or `folded` to start it folded.
 */
export function Fold({
  title,
  color = "primary",
  weight,
  heading,
  spacing = "xs",
  open: kept,
  onToggle,
  folded = false,
  children,
}: {
  title: string;
  color?: "primary" | "accent" | undefined;
  weight?: "semibold" | undefined;
  /** The title is this heading's, for a fold that is a part of a page. */
  heading?: "h2" | "h3" | undefined;
  /** The room between the title and what it holds once open. */
  spacing?: "xs" | "sm" | undefined;
  open?: boolean | undefined;
  onToggle?: (() => void) | undefined;
  /** Where the fold keeps its own state, whether it starts folded. */
  folded?: boolean | undefined;
  children: ReactNode;
}) {
  const [own, setOwn] = useState(!folded);
  const [moving, setMoving] = useState(false);
  const open = kept ?? own;
  const words = title.trim().split(/\s+/);
  const last = words.pop();
  const toggle = () => {
    setMoving(true);
    if (onToggle) onToggle();
    else setOwn((o) => !o);
  };
  const button = (
    <button
      type="button"
      aria-expanded={open}
      onClick={toggle}
      className={cn("fold-title", focusRing)}
    >
      <Text as="span" font="label" color={color} {...(weight ? { weight } : {})}>
        {words.length ? `${words.join(" ")} ` : null}
        <span className="fold-tail">
          {last} <ChevronGlyph direction="right" className="fold-chevron" />
        </span>
      </Text>
    </button>
  );
  const Heading = heading;
  return (
    <VStack spacing={spacing}>
      {Heading ? <Heading>{button}</Heading> : button}
      <div
        className="fold-body"
        data-open={open || undefined}
        data-moving={moving || undefined}
        inert={!open}
        onTransitionEnd={(e) => {
          if (e.target === e.currentTarget) setMoving(false);
        }}
      >
        <div className="fold-body-inner">{children}</div>
      </div>
    </VStack>
  );
}
