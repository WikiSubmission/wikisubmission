"use client";

import {
  ChevronGlyph,
  cn,
  focusRing,
  GlyphButton,
  HStack,
  NavLink,
  SearchGlyph,
  Text,
  TextButton,
  VStack,
} from "@ws/ui";
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";

/** How a bar's leading side opens as it pins: to an equal of the other side, or to its words. */
const OPEN = {
  center: "grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]",
  leading: "grid-cols-[auto_auto_minmax(0,1fr)]",
} as const;
const SHUT = {
  center: "grid-cols-[minmax(0,0fr)_auto_minmax(0,1fr)]",
  leading: OPEN.leading,
} as const;

/**
 * A page's row of controls and what they choose among, where the row is also the page's bar: it
 * stands at the head of its content, its controls at the leading edge and its search at the
 * trailing one, and as the page scrolls it pins beneath the navbar, where the bar's glass comes in
 * behind it and the way back and the page's name open at its leading side. It is one row
 * throughout, so nothing on it is swapped for a copy. Pinned, its controls move to the center, or
 * stay beside the name (`pinned`). On a phone the name is left out, and the search waits behind its
 * glyph and takes the row while it is in use; where finding is the page's work (`stacked`) it keeps a
 * row of its own beneath the controls instead, and both rows pin.
 */
export function PinnedBar({
  label,
  title,
  back,
  controls,
  search,
  pinned: place = "leading",
  stacked = false,
  content,
  children,
}: {
  label: string;
  title: string;
  /** The way back, which the name is part of, and where it leads, for a screen reader. */
  back?: { href: string; label: string };
  controls: ReactNode;
  search: ReactNode;
  pinned?: keyof typeof OPEN;
  /** On a phone, the search open on a row of its own rather than behind its glyph. */
  stacked?: boolean;
  /** The content the bar heads, for `toHead`. */
  content: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}) {
  const [pinned, setPinned] = useState(false);
  const [finding, setFinding] = useState(false);
  const mark = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const searching = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = mark.current;
    const own = row.current;
    if (!node || !own) return;
    // Where the row pins, read from it: it is pinned once the place it started from is above that.
    const top = Math.round(Number.parseFloat(getComputedStyle(own).top)) + 1;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry) setPinned(!entry.isIntersecting && entry.boundingClientRect.top < top);
      },
      { rootMargin: `${-top}px 0% 0% 0%` },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (finding) searching.current?.querySelector("input")?.focus();
  }, [finding]);

  const turn = "transition-[grid-template-columns,opacity] duration-settle ease-settle";
  return (
    <VStack spacing="sm" className="relative">
      <div ref={mark} aria-hidden className="absolute top-0" />
      <div ref={row} data-pinned-bar={pinned} className="sticky top-hit z-subbar">
        {/* The bar's glass, across the window though the row keeps the page's column. */}
        <div
          aria-hidden
          data-pinned={pinned}
          className={cn(
            "bar-glass pinned-ground absolute inset-y-0 left-1/2 w-screen -translate-x-1/2 transition-opacity duration-settle ease-settle",
            !pinned && "opacity-0",
          )}
        />
        <nav
          aria-label={label}
          className={cn(
            "relative h-hit items-center",
            finding ? "flex md:grid" : "grid",
            turn,
            pinned ? OPEN[place] : SHUT[place],
            stacked && "max-md:h-auto max-md:grid-cols-[minmax(0,1fr)]",
          )}
        >
          <div
            inert={!pinned}
            className={cn(
              "grid min-w-0",
              turn,
              pinned || place === "center"
                ? "grid-cols-[minmax(0,1fr)]"
                : "grid-cols-[minmax(0,0fr)]",
              !pinned && "opacity-0",
              (finding || stacked) && "max-md:hidden",
            )}
          >
            <div className="flex min-w-0 overflow-hidden">
              {back ? (
                // The chevron and the name are one link, the bar's height, so either goes back.
                <NavLink
                  href={back.href}
                  font="label-sm"
                  aria-label={back.label}
                  title={back.label}
                  className={cn(
                    "flex h-hit min-w-hit items-center gap-sm rounded-control pe-md",
                    focusRing,
                  )}
                >
                  <ChevronGlyph direction="back" className="shrink-0" aria-hidden />
                  <span className="truncate max-md:hidden">{title}</span>
                </NavLink>
              ) : (
                <Text as="span" font="label-sm" className="truncate pe-md max-md:hidden">
                  {title}
                </Text>
              )}
            </div>
          </div>
          <div
            className={cn(
              "flex min-w-0",
              finding && "max-md:hidden",
              stacked && "max-md:h-hit max-md:items-center",
            )}
          >
            {controls}
          </div>
          <HStack
            spacing="sm"
            className={cn(
              "min-w-0 flex-1 justify-end ps-sm",
              (finding || stacked) && "max-md:ps-0",
              stacked && "max-md:h-hit",
            )}
          >
            <div
              ref={searching}
              className={cn("w-full min-w-0 md:w-sidebar", !finding && !stacked && "max-md:hidden")}
            >
              {search}
            </div>
            {stacked ? null : finding ? (
              <TextButton font="label-sm" className="md:hidden" onClick={() => setFinding(false)}>
                Cancel
              </TextButton>
            ) : (
              <GlyphButton
                className="shrink-0 md:hidden"
                aria-label="Search"
                onClick={() => setFinding(true)}
              >
                <SearchGlyph aria-hidden />
              </GlyphButton>
            )}
          </HStack>
        </nav>
      </div>
      <div ref={content}>{children}</div>
    </VStack>
  );
}

/** Brings what the bar's controls changed to just beneath it, where a reader is past its head. */
export function toHead(content: HTMLElement | null) {
  const bar = document.querySelector('[data-pinned-bar="true"]');
  if (!content?.parentElement || !bar) return;
  const gap = Number.parseFloat(getComputedStyle(content.parentElement).rowGap) || 0;
  const top = content.getBoundingClientRect().top - bar.getBoundingClientRect().bottom - gap;
  // A point further, so the bar stays pinned rather than resting where it starts.
  window.scrollBy({ top: top + 2, behavior: "instant" });
}
