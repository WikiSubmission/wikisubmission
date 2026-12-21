"use client";

import { designTokens } from "@ws/tokens";
import {
  type AriaRole,
  type ReactNode,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useRef,
} from "react";
import { cn } from "./cn.ts";
import { LiquidGlass } from "./liquid-glass.tsx";

/** The air between the card and its anchor, and the least it keeps from the viewport's edges. */
const GUTTER = designTokens.space.sm;

export interface PopoverProps {
  /** The element it points at. It opens above it when there is room, below otherwise. */
  anchor: RefObject<HTMLElement | null> | HTMLElement | null;
  open: boolean;
  /** Prefer the side beneath the anchor; a glance prefers above. */
  side?: "above" | "below";
  /**
   * Centered on the anchor, as a glance is, hung from its leading edge, or from its trailing edge
   * for a control at the end of a row.
   */
  alignment?: "center" | "leading" | "trailing";
  /** A glance passes the pointer through; a card that is operated takes it. */
  interactive?: boolean;
  /** As wide as its anchor, flush with it: a menu that belongs to the control beneath it. */
  fit?: boolean;
  id?: string;
  role?: AriaRole;
  "aria-label"?: string;
  className?: string;
  children: ReactNode;
}

const resolve = (a: PopoverProps["anchor"]) => (a && "current" in a ? a.current : a);

/**
 * A card set beside an element, on the top layer so no scroller clips it and no transform carries
 * it: the card surface with its hairline at corners 20, never a shadow. It opens on the preferred
 * side when it fits and on the other when it does not, and holds inside the viewport's gutters.
 * Taller than the room on either side, it stops at the room it has, and a menu scrolls within it
 * (a phone's dashboard picker). While open it follows its anchor as the page or a sheet scrolls. Opening and closing are the
 * caller's; WordRow's glance builds on it. It is the floating glass: in light a see-through body
 * over a strong blur, lifted; in dark the card.
 */
export function Popover({
  anchor,
  open,
  side = "above",
  alignment = "center",
  interactive = false,
  fit = false,
  className,
  children,
  ...rest
}: PopoverProps) {
  const ref = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!open || !el) return;
    if (!el.matches(":popover-open")) el.showPopover();
    // Moving an open glance to the next word should keep it in the top layer.
    return () => {
      if (el.matches(":popover-open")) el.hidePopover();
    };
  }, [open]);

  const place = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const target = resolve(anchor);
    if (!target) return;
    const a = target.getBoundingClientRect();
    if (fit) el.style.width = `${Math.round(a.width)}px`;
    const gutter = GUTTER;
    // Its layout width, not its box on screen: a glance opens scaled down for its spring, and
    // the scaled box, a fifth narrower, set it that much too far toward the edge it then ran past.
    const width = el.offsetWidth;
    // The viewport less a page's scrollbar, which the window's own width counts.
    const across = document.documentElement.clientWidth;
    // Its whole height, read past any cap set before, so a cap never shrinks what it measures.
    const held = body.current ?? el;
    const height = held.scrollHeight + el.offsetHeight - el.clientHeight;
    // The foot of what can be seen: a phone's keyboard covers the window without shortening it.
    const seen = window.visualViewport;
    const foot = seen ? seen.offsetTop + seen.height : window.innerHeight;
    const room = { above: a.top - gutter, below: foot - a.bottom - gutter };
    const other = side === "above" ? "below" : "above";
    const at = room[side] >= height || room[side] >= room[other] ? side : other;
    const shown = Math.min(height, Math.max(room[at], 0));
    el.style.maxHeight = shown < height ? `${Math.floor(shown)}px` : "";
    const top = at === "above" ? a.top - shown - gutter / 2 : a.bottom + gutter / 2;
    const rtl = alignment !== "center" && getComputedStyle(target).direction === "rtl";
    const fromEnd = alignment === "trailing" ? !rtl : rtl;
    const wanted =
      alignment === "center"
        ? a.left + a.width / 2 - width / 2
        : fromEnd
          ? a.right - width
          : a.left;
    const left = Math.min(Math.max(wanted, gutter), across - width - gutter);
    el.style.top = `${Math.round(top)}px`;
    el.style.left = `${Math.round(Math.max(left, gutter))}px`;
    if (el.dataset.side !== at) el.dataset.side = at;
  }, [anchor, side, alignment, fit]);

  // Neighbors share the same open card, scroll listeners and size observer.
  const latest = useRef(place);
  useLayoutEffect(() => {
    latest.current = place;
    if (open) place();
  }, [open, place]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!open || !el) return;
    let frame = 0;
    const again = (e?: Event) => {
      // Its own scrolling moves nothing beneath it.
      if (e?.target instanceof Node && el.contains(e.target)) return;
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          latest.current();
        });
    };
    // Scroll events do not bubble; capturing them hears the sheet's scroller as well as the page.
    document.addEventListener("scroll", again, { passive: true, capture: true });
    window.addEventListener("resize", again);
    // The keyboard rising, or a pinch, moves what is seen without a word to the window.
    window.visualViewport?.addEventListener("resize", again);
    window.visualViewport?.addEventListener("scroll", again);
    // Content that grows or shrinks after it opens (a menu unfolding its choices) is measured
    // again, or the card outgrows the room with no cap to scroll within.
    const watch = new ResizeObserver(() => again());
    watch.observe(el);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", again, { capture: true });
      window.removeEventListener("resize", again);
      window.visualViewport?.removeEventListener("resize", again);
      window.visualViewport?.removeEventListener("scroll", again);
    };
  }, [open]);

  if (!open) return null;
  return (
    <div
      ref={ref}
      popover="manual"
      className={cn(
        "popover glass-float rounded-card",
        !interactive && "pointer-events-none",
        className,
      )}
      {...rest}
    >
      <LiquidGlass floating kind="panel" />
      <div ref={body} className="popover-body">
        {children}
      </div>
    </div>
  );
}
