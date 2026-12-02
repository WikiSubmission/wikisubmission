"use client";

import {
  Children,
  isValidElement,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { cn } from "./cn.ts";
import { shuffle as dealt } from "./random.ts";

/** How far each row sets in from the first, so the rows lie as courses of brick do. */
const COURSE = ["", "ps-lg", "ps-md"] as const;
/** The drift, in pixels a second: slow enough to read a chip as it passes. */
const DRIFT = 16;
/** How long a hand's own move holds the drift before it picks up again. */
const HOLD_MS = 2500;
/** How far a touch goes across before it moves the wall rather than presses a chip. */
const PULL = 6;

/** A chip's words, to weigh how much of a row it takes. */
function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

/** The wall as drawn: each chip's width by its place among the children, the gap, each row's inset. */
interface Measured {
  chips: number[];
  gap: number;
  insets: number[];
}

/** `x` onto one turn of `period`. */
const wrap = (x: number, period: number) => (period > 0 ? ((x % period) + period) % period : 0);

/**
 * The chips dealt into rows so the rows come out near one length: the longest chip first, each to
 * the shortest row so far, then each row in the order the chips were dealt. Once the wall is drawn
 * a chip weighs its width and a row starts at its inset; before, a chip weighs its words and its
 * capsule. Answers the children's places, row by row.
 */
function lay(order: number[], rows: number, weigh: (i: number) => number, insets: number[] = []) {
  const count = Math.min(rows, order.length);
  const dealt: number[][] = Array.from({ length: count }, () => []);
  const lengths = dealt.map((_, r) => insets[r] ?? 0);
  for (const i of [...order].sort((a, b) => weigh(b) - weigh(a))) {
    const r = lengths.indexOf(Math.min(...lengths));
    dealt[r]?.push(i);
    lengths[r] = (lengths[r] ?? 0) + weigh(i);
  }
  return dealt.map((row) => row.sort((a, b) => order.indexOf(a) - order.indexOf(b)));
}

/**
 * Many short choices laid as a wall of brick: dealt in turn into a few rows, each row set in from
 * the one above and dealt by the chips' drawn widths so the rows run near one length, faded over a
 * chip's length at both ends. A wall wider than its place drifts slowly on its own in an endless
 * loop, each row looping at its own length (drawn as many times as covers the place, so the seam
 * never shows), so every gap is a chip's gap however the rows' lengths differ, as the app's wall
 * loops (`Bricks.swift`); where the rows had shared one loop, a short row's chips stood apart to
 * fill it. The copies answer a press like the first, since the drift brings them under the hand,
 * but are hidden from assistive technology and out of the tab order. A sideways scroll or a pull
 * across moves the wall, which waits a while after and then drifts on from there; it rests while
 * the pointer is on it and while a chip has the focus, which it brings into view. Under Reduce
 * Motion it never drifts, standing at its middle as a plain sideways scroll. A wall that fits
 * stands still, centered (a sheet's openings) or at the leading edge with the words above it (a
 * page's section), its rows lined up that way and none set in, since a row of a chip or two set in
 * reads as out of line (a few openings, the fallback's); either way it never fades. With
 * `shuffle`, the chips are dealt in a new random order each time the wall is shown, in the browser
 * once the page has arrived, and the wall fades in then. For a large set of chips: the chat's
 * openings.
 */
export function Bricks({
  rows = 3,
  alignment = "center",
  shuffle = false,
  label,
  className,
  children,
}: {
  rows?: number;
  /** Where a wall that fits stands: under a centered title, or under a heading at the leading edge. */
  alignment?: "center" | "leading";
  /** A new random order each time it is shown. */
  shuffle?: boolean;
  /** Names the set for assistive technology: "Questions to ask". */
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);
  const [loops, setLoops] = useState(false);
  /** How many times each row is drawn while it loops, enough to cover the place at any turn. */
  const [copies, setCopies] = useState<number[]>([]);
  /** Each row's loop, its length and its inset, read as the wall changes size, never in a frame. */
  const turns = useRef<{ periods: number[]; insets: number[] }>({ periods: [], insets: [] });
  const given = Children.toArray(children);
  // The order is dealt after mounting, so the server's page and the browser's first agree.
  const [order, setOrder] = useState<number[] | null>(null);
  useEffect(() => {
    if (shuffle) setOrder(dealt(given.length));
  }, [shuffle, given.length]);
  const waiting = shuffle && order?.length !== given.length;
  const dealtOrder = order && !waiting ? order : given.map((_, i) => i);
  // The chips' widths, read once the wall is drawn, so the rows are dealt by what they take.
  const [measured, setMeasured] = useState<Measured | null>(null);
  const sized = measured?.chips.length === given.length ? measured : null;
  const courses = lay(
    dealtOrder,
    rows,
    (i) => (sized ? (sized.chips[i] ?? 0) + sized.gap : textOf(given[i]).length + 6),
    sized?.insets,
  );

  // Each chip's width, by its place among the children, read from the wall as first drawn and
  // again once the faces have loaded, since a chip is as wide as its words set; and again as the
  // wall starts or stops outgrowing its place, since the rows are set in only while it does.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new set of chips, or the wall outgrowing its place, is the trigger
  useLayoutEffect(() => {
    const wall = first.current;
    if (!wall) return;
    const read = () => {
      const chips: number[] = [];
      const insets: number[] = [];
      // The wall's own gap between rows is the chips' gap.
      const gap = Number.parseFloat(getComputedStyle(wall).rowGap) || 0;
      Array.from(wall.children).forEach((row, r) => {
        insets[r] = Number.parseFloat(getComputedStyle(row).paddingInlineStart) || 0;
        const one = row.querySelector<HTMLElement>("[data-places]");
        const places = one?.dataset.places?.split(",").map(Number) ?? [];
        Array.from(one?.children ?? []).forEach((chip, k) => {
          const i = places[k];
          if (i !== undefined) chips[i] = (chip as HTMLElement).offsetWidth;
        });
      });
      setMeasured({ chips, gap, insets });
    };
    read();
    let live = true;
    document.fonts?.ready.then(() => {
      if (live) read();
    });
    return () => {
      live = false;
    };
  }, [given.length, overflows]);

  // Whether a row (its inset and one drawing of its chips) outgrows the place, each row's loop,
  // and how many drawings cover the place, kept as either changes size.
  useLayoutEffect(() => {
    const el = ref.current;
    const wall = first.current;
    if (!el || !wall) return;
    const measure = () => {
      const gap = Number.parseFloat(getComputedStyle(wall).rowGap) || 0;
      const periods: number[] = [];
      const insets: number[] = [];
      let longest = 0;
      Array.from(wall.children).forEach((row, r) => {
        const inset = Number.parseFloat(getComputedStyle(row).paddingInlineStart) || 0;
        const one = row.querySelector<HTMLElement>("[data-places]")?.offsetWidth ?? 0;
        periods[r] = one + gap;
        insets[r] = inset;
        longest = Math.max(longest, inset + one);
      });
      turns.current = { periods, insets };
      setOverflows(longest > el.clientWidth + 1);
      const needed = periods.map((p) =>
        p > 0 ? Math.max(2, Math.ceil((el.clientWidth + gap) / p) + 1) : 2,
      );
      setCopies((was) =>
        was.length === needed.length && was.every((n, r) => n === needed[r]) ? was : needed,
      );
    };
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(el);
    sizes.observe(wall);
    return () => sizes.disconnect();
  }, []);

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const decide = () => setLoops(overflows && !still.matches);
    decide();
    still.addEventListener("change", decide);
    return () => still.removeEventListener("change", decide);
  }, [overflows]);

  // Standing still, the wall opens at its middle; a right-to-left page counts from the other end.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || loops || !overflows) return;
    const middle = (el.scrollWidth - el.clientWidth) / 2;
    el.scrollLeft = getComputedStyle(el).direction === "rtl" ? -middle : middle;
  }, [loops, overflows]);

  // The drift: one position for the wall, which moves on each frame, and each row shifted by it
  // wrapped onto that row's own loop. A row starts at its inset, the drawing before it filling
  // the room to its leading side, so no row ever opens on a gap.
  useEffect(() => {
    const el = ref.current;
    const wall = first.current;
    if (!el || !wall || !loops) return;
    const rtl = getComputedStyle(el).direction === "rtl" ? -1 : 1;
    let at = 0;
    let last = performance.now();
    let held = 0;
    let resting = false;
    let frame = 0;
    const place = () => {
      const { periods, insets } = turns.current;
      Array.from(wall.children).forEach((row, r) => {
        const strip = row.firstElementChild as HTMLElement | null;
        if (!strip) return;
        const inset = insets[r] ?? 0;
        const shift = wrap(at - inset, periods[r] ?? 0) + inset;
        strip.style.transform = `translate3d(${-shift * rtl}px, 0, 0)`;
      });
    };
    place();
    const step = (now: number) => {
      frame = 0;
      const dt = Math.min(now - last, 100) / 1000;
      last = now;
      if (!resting && now > held) {
        at += DRIFT * dt;
        place();
      }
      frame = requestAnimationFrame(step);
    };
    // It drifts only while on screen; off it, nothing runs.
    const sight = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        if (!frame) {
          last = performance.now();
          frame = requestAnimationFrame(step);
        }
      } else if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    });
    sight.observe(el);
    const sizes = new ResizeObserver(place);
    sizes.observe(wall);
    // A sideways scroll moves the wall; an upright one is the page's.
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      at += e.deltaX * rtl;
      held = performance.now() + HOLD_MS;
      place();
    };
    // A touch pulled across moves the wall with it; the press it ends on is no press.
    let pull: { x: number; at: number; moved: boolean } | null = null;
    let pulled = false;
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      pull = { x: e.clientX, at, moved: false };
    };
    const move = (e: PointerEvent) => {
      if (!pull) return;
      const dx = e.clientX - pull.x;
      if (!pull.moved && Math.abs(dx) < PULL) return;
      pull.moved = true;
      at = pull.at - dx * rtl;
      held = Number.POSITIVE_INFINITY;
      place();
    };
    const up = () => {
      if (pull?.moved) {
        pulled = true;
        held = performance.now() + HOLD_MS;
      }
      pull = null;
    };
    const press = (e: MouseEvent) => {
      if (!pulled) return;
      pulled = false;
      e.preventDefault();
      e.stopPropagation();
    };
    const rest = () => {
      resting = true;
    };
    const wake = () => {
      resting = el.matches(":hover") || el.contains(document.activeElement);
    };
    // A chip reached by the keyboard is brought to the middle, where the fade cannot hide it.
    const focus = (e: FocusEvent) => {
      resting = true;
      const chip = e.target as HTMLElement;
      const box = el.getBoundingClientRect();
      const it = chip.getBoundingClientRect();
      if (it.left >= box.left && it.right <= box.right) return;
      at += (it.left + it.width / 2 - (box.left + box.width / 2)) * rtl;
      place();
    };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("click", press, true);
    el.addEventListener("pointerenter", rest);
    el.addEventListener("pointerleave", wake);
    el.addEventListener("focusin", focus);
    el.addEventListener("focusout", wake);
    return () => {
      cancelAnimationFrame(frame);
      sight.disconnect();
      sizes.disconnect();
      for (const row of Array.from(wall.children)) {
        const strip = row.firstElementChild as HTMLElement | null;
        if (strip) strip.style.transform = "";
      }
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("click", press, true);
      el.removeEventListener("pointerenter", rest);
      el.removeEventListener("pointerleave", wake);
      el.removeEventListener("focusin", focus);
      el.removeEventListener("focusout", wake);
    };
  }, [loops]);

  // The copies' chips are pressed by a pointer alone: out of the tab order, so a keyboard meets
  // each choice once.
  useEffect(() => {
    if (!loops) return;
    for (const el of first.current?.querySelectorAll<HTMLElement>(
      "[data-copy] a, [data-copy] button, [data-copy] [tabindex]",
    ) ?? [])
      el.tabIndex = -1;
  });

  return (
    // biome-ignore lint/a11y/useSemanticElements: a set of choices to press, not a form's fields
    <div
      ref={ref}
      role="group"
      aria-label={label}
      data-fade={overflows ? "start end" : undefined}
      className={cn(
        "bricks scroll-quiet flex w-full min-w-0 transition-opacity duration-settle ease-settle",
        // Looping, the wall moves itself and a touch across is its own; standing, it scrolls.
        loops ? "touch-pan-y overflow-hidden" : "overflow-x-auto",
        waiting ? "opacity-0" : "opacity-100",
        className,
      )}
    >
      <div
        ref={first}
        className={cn(
          "flex w-max shrink-0 flex-col gap-xs py-xs",
          !loops && (overflows || alignment === "center") && "px-xs",
          !overflows && (alignment === "center" ? "mx-auto items-center" : "items-start"),
        )}
      >
        {courses.map((course, r) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: a course is its place in the wall
            key={r}
            className={cn("flex", overflows && COURSE[r % COURSE.length])}
          >
            <div className="flex gap-xs">
              <div data-places={course.join(",")} className="flex gap-xs">
                {course.map((i) => given[i])}
              </div>
              {loops
                ? Array.from({ length: (copies[r] ?? 2) - 1 }, (_, k) => (
                    <div
                      // biome-ignore lint/suspicious/noArrayIndexKey: a copy is its place in the row
                      key={k}
                      data-copy
                      aria-hidden
                      className="flex gap-xs"
                    >
                      {course.map((i) => given[i])}
                    </div>
                  ))
                : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
