"use client";

import { type ComponentProps, type ElementType, type ReactNode, useEffect, useRef } from "react";
import { cn, focusRing } from "./cn.ts";
import { PlusGlyph } from "./icons.tsx";
import { LinkElement } from "./link.tsx";
import { Rail } from "./rail.tsx";

export interface CardTabsProps {
  /** Names the set: "Variant". */
  label: string;
  children: ReactNode;
}

/**
 * The switch among a few things of one kind, each a card that says enough of itself to choose by,
 * where a Segmented would only name them. The chosen one is filled with the prominent glass of a
 * choice made and the rest lie on the fill, and what follows on the page is the chosen one's. They share the width there
 * is and scroll sideways past it, so one more never pushes the page down.
 */
export function CardTabs({ label, children }: CardTabsProps) {
  const first = useRef<HTMLSpanElement>(null);
  const shown = useRef<Element | null>(null);
  // The chosen card is brought whole into the row, on a phone or among many.
  useEffect(() => {
    const row = first.current?.parentElement;
    const chosen = row?.querySelector('[aria-current="page"], [aria-pressed="true"]') ?? null;
    if (!row || !chosen || chosen === shown.current) return;
    shown.current = chosen;
    const edge = row.getBoundingClientRect();
    const card = chosen.getBoundingClientRect();
    if (card.left < edge.left || card.right > edge.right)
      row.scrollLeft += card.left + card.width / 2 - (edge.left + edge.width / 2);
  });
  return (
    <Rail role="group" aria-label={label} className="card-tabs items-stretch gap-sm">
      <span ref={first} hidden />
      {children}
    </Rail>
  );
}

export type CardTabProps<T extends ElementType = typeof LinkElement> = {
  /** The router's link for an address, or a button. */
  as?: T;
  /** What it is known by, in a small square: an `Artwork`. */
  picture: ReactNode;
  label: string;
  /** Where it stands, in a few words: "2 to hear". */
  note?: ReactNode;
  /** Whether what follows is its own. Left out, the card is an act and never chosen. */
  selected?: boolean;
} & Omit<ComponentProps<T>, "as" | "children" | "className">;

export function CardTab<T extends ElementType = typeof LinkElement>({
  as,
  picture,
  label,
  note,
  selected,
  ...rest
}: CardTabProps<T>) {
  const Tag = (as ?? LinkElement) as ElementType;
  const button = as === "button";
  return (
    <Tag
      {...(button
        ? { type: "button", "aria-pressed": selected }
        : { "aria-current": selected ? "page" : undefined })}
      {...rest}
      className={cn(
        "card-tab group flex items-center gap-sm rounded-card p-sm text-start",
        "swell transition-colors duration-fast",
        selected ? "glass-prominent" : "bg-fill text-ink-2 hover:bg-fill-2 hover:text-ink-1",
        focusRing,
      )}
    >
      <span className="card-tab-picture flex shrink-0">{picture}</span>
      <span className="flex min-w-0 flex-col">
        <span className="text-label-sm whitespace-nowrap">{label}</span>
        {note ? <span className="card-tab-note text-caption whitespace-nowrap">{note}</span> : null}
      </span>
    </Tag>
  );
}

/** The last of the cards: the way to add one, a plus on the fill. It is never the chosen one. */
export function CardTabAdd({
  label,
  asking = false,
  onSelect,
}: {
  label: string;
  /** Whether it is asking what to add. */
  asking?: boolean;
  onSelect: () => void;
}) {
  return (
    <CardTab
      as="button"
      label={label}
      aria-expanded={asking}
      onClick={onSelect}
      picture={
        <span className="flex size-hit items-center justify-center rounded-control bg-fill">
          <PlusGlyph aria-hidden />
        </span>
      }
    />
  );
}
