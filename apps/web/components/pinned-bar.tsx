"use client";

import { ChevronGlyph, cn, focusRing, HStack, NavLink, Text, VStack } from "@ws/ui";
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

/** Track the start of the row independently of its sticky position. */
export function usePinnedBar() {
  const [pinned, setPinned] = useState(false);
  const mark = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = mark.current;
    const own = row.current;
    if (!node || !own) return;
    // Where the row pins, read from it: it is pinned once the place it started from is above that.
    let observer: IntersectionObserver;
    const watch = () => {
      observer?.disconnect();
      const top = Math.round(Number.parseFloat(getComputedStyle(own).top)) + 1;
      observer = new IntersectionObserver(
        ([entry]) => {
          if (entry) setPinned(!entry.isIntersecting && entry.boundingClientRect.top < top);
        },
        { rootMargin: `${-top}px 0% 0% 0%` },
      );
      observer.observe(node);
    };
    watch();
    window.addEventListener("resize", watch);
    return () => {
      window.removeEventListener("resize", watch);
      observer.disconnect();
    };
  }, []);

  return { pinned, mark, row };
}

/**
 * A page's row of controls and what they choose among, where the row is also the page's bar: it
 * stands at the head of its content, its controls at the leading edge and its search at the
 * trailing one, and as the page scrolls it pins beneath the navbar, where the bar's glass comes in
 * behind it and the way back and the page's name open at its leading side. It is one row
 * throughout, so nothing on it is swapped for a copy. Pinned, its controls move to the center, or
 * stay beside the name (`pinned`). On a phone the name is left out. Its search is a button
 * (`PageSearch`), or, where finding is the page's work (`finds`), a field that narrows what the page
 * lists: on a phone it stands at the leading edge, the controls after it, so what the page gives
 * there is a glyph or two.
 */
export function PinnedBar({
  label,
  title,
  back,
  controls,
  search,
  pinned: place = "leading",
  finds = false,
  spacing = "sm",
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
  /** The search is a field, at the head of the row on a phone. */
  finds?: boolean;
  /**
   * The room beneath the row: close where its controls order or narrow what is there, a section's
   * where they are the page's parts, so a part's own filters read with what they filter.
   */
  spacing?: "sm" | "lg";
  /** The content the bar heads, for `toHead`. */
  content: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}) {
  const { pinned, mark, row } = usePinnedBar();
  const turn = "transition-[grid-template-columns,opacity] duration-settle ease-settle";
  return (
    <VStack spacing={spacing} className="relative">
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
            finds ? "flex md:grid" : "grid",
            turn,
            pinned ? OPEN[place] : SHUT[place],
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
              finds && "max-md:hidden",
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
                  <span className="pinned-title overflow-hidden whitespace-nowrap max-md:hidden">
                    {title}
                  </span>
                </NavLink>
              ) : (
                <Text
                  as="span"
                  font="label-sm"
                  className="pinned-title overflow-hidden whitespace-nowrap pe-md max-md:hidden"
                >
                  {title}
                </Text>
              )}
            </div>
          </div>
          <div
            className={cn(
              "flex min-w-0",
              finds && "max-md:order-last max-md:shrink-0 max-md:ps-sm",
            )}
          >
            {controls}
          </div>
          <HStack
            spacing="sm"
            className={cn("min-w-0 flex-1 justify-end ps-sm", finds && "max-md:ps-0")}
          >
            {finds ? <div className="w-full min-w-0 md:w-sidebar">{search}</div> : search}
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
