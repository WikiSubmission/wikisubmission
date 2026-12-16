"use client";

import { ClearButton, cn, focusRing, LiquidGlass, PlusGlyph, TabsGlyph, UI_COPY } from "@ws/ui";
import type { ComponentProps, ReactNode } from "react";

/*
 * The tray of kept pages: the button beside the capsule that opens it, the tray, a kept page's
 * card and the New tab card before them.
 */

interface DockTabsButtonProps extends Omit<ComponentProps<"button">, "children"> {
  /** How many pages are kept, drawn beside the glyph. */
  count: number;
  /** The tray is up. */
  expanded: boolean;
}

/**
 * The way to the kept pages, beside the capsule: two squares and how many there are, in a capsule of
 * the dock's glass as tall as the capsule. It opens the tray and closes it again.
 */
export function DockTabsButton({ count, expanded, className, ...rest }: DockTabsButtonProps) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      aria-label={UI_COPY.tabsOpen(count)}
      className={cn(
        "choice bar-float text-subhead inline-flex h-hit-lg min-w-hit-lg shrink-0 items-center justify-center gap-xs rounded-pill px-md tabular-nums [&>svg]:size-icon-md",
        expanded ? "glass-prominent" : "text-ink-1",
        focusRing,
        className,
      )}
      {...rest}
    >
      <LiquidGlass floating chosen={expanded} />
      <TabsGlyph />
      {count}
    </button>
  );
}

/**
 * The tray: a line naming the kept pages and their count with Clear all at its end, over a row
 * of small cards that scrolls sideways, New tab first and then the kept pages, oldest first.
 */
export function DockTabs({
  id,
  label,
  count,
  onClear,
  children,
}: {
  /** For the tabs button to name the tray it opens. */
  id?: string | undefined;
  label: string;
  count: number;
  onClear: () => void;
  children: ReactNode;
}) {
  return (
    <div id={id} className="flex flex-col gap-sm">
      {/* The count and Clear all share one line and one size; letting every page go is destructive, so it is in the danger ink. Clear all is 24 tall, the least a target may be. */}
      <div className="text-caption flex items-baseline justify-between px-xs">
        <span className="text-ink-3 tabular-nums">{UI_COPY.tabCount(count)}</span>
        <button
          type="button"
          onClick={onClear}
          className={cn(
            "-mx-xs inline-flex h-icon-lg items-center rounded-pill px-xs text-danger transition-colors hover:bg-danger-wash",
            focusRing,
          )}
        >
          {UI_COPY.clearAll}
        </button>
      </div>
      <ul aria-label={label} className="dock-tabs-row scroll-quiet">
        {children}
      </ul>
    </div>
  );
}

interface DockTabProps {
  glyph: ReactNode;
  title: ReactNode;
  caption?: ReactNode;
  /** The page in the sheet now: bordered in the accent, where the reader already is. */
  selected?: boolean;
  onOpen: () => void;
  onDismiss: () => void;
  /** What the page is called to assistive technology, for the two buttons' names. */
  label: string;
}

/**
 * A kept page in the tray: a small card of the dock's glass with the glyph, the title over its
 * caption, and an x at its top corner that lets the page go. The card opens it.
 */
export function DockTab({
  glyph,
  title,
  caption,
  selected,
  onOpen,
  onDismiss,
  label,
}: DockTabProps) {
  return (
    <li
      className="dock-option dock-option-in dock-tab-card bar-float relative flex shrink-0 rounded-card"
      data-selected={selected}
    >
      <LiquidGlass floating kind="panel" />
      <button
        type="button"
        aria-current={selected ? "page" : undefined}
        aria-label={selected ? `${label}, open now` : label}
        onClick={onOpen}
        className={cn(
          "group/tab flex size-full min-w-0 flex-col items-start justify-between gap-xs rounded-card p-sm text-start",
          focusRing,
        )}
      >
        <span
          className="flex size-icon-md shrink-0 items-center justify-center text-ink-2"
          aria-hidden
        >
          {glyph}
        </span>
        <span className="flex w-full min-w-0 flex-col">
          <span className="text-label truncate text-ink-1">{title}</span>
          {caption ? <span className="text-caption truncate text-ink-3">{caption}</span> : null}
        </span>
      </button>
      <ClearButton
        className="absolute end-sm top-sm"
        aria-label={UI_COPY.closeOne(label)}
        onClick={onDismiss}
      />
    </li>
  );
}

/**
 * The row's first card: a plus over "New tab", a card of the dock's glass the size of a kept
 * page's. Color is the whole hover.
 */
export function DockNewTab({ className, type = "button", ...rest }: ComponentProps<"button">) {
  return (
    <li className="dock-option-in dock-tab-card flex shrink-0">
      <button
        type={type}
        className={cn(
          "bar-float text-label flex size-full flex-col items-center justify-center gap-xs rounded-card text-ink-1",
          focusRing,
          className,
        )}
        {...rest}
      >
        <LiquidGlass floating kind="panel" />
        <span className="flex size-icon-md items-center justify-center" aria-hidden>
          <PlusGlyph />
        </span>
        {UI_COPY.newTab}
      </button>
    </li>
  );
}
