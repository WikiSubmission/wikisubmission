"use client";

import {
  BackwardGlyph,
  ChevronGlyph,
  ChipLink,
  cn,
  DismissBadge,
  ForwardGlyph,
  focusRing,
  LiquidGlass,
  PauseGlyph,
  PlayGlyph,
  SearchGlyph,
  ThinkingStar,
  UI_COPY,
} from "@ws/ui";
import type {
  ComponentProps,
  CSSProperties,
  ElementType,
  PointerEventHandler,
  ReactNode,
  Ref,
} from "react";
import {
  cloneElement,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

/** How long the visible area is followed after a keyboard event, past the keyboard's own rise. */
const FOLLOW_MS = 700;
/** Frames the visible area must hold still for before it is left be. */
const SETTLED_FRAMES = 6;

/**
 * How far an on-screen keyboard has pushed the visible area up from the foot of the layout, and
 * how tall the visible area is, while `active`. A fixed dock rides on the first and caps its panel
 * with the second, so the field stays above the keyboard with its suggestions in view.
 */
function useVisualViewport(active: boolean) {
  const [box, setBox] = useState<{ lift: number; room: number } | null>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!active || !vv) {
      setBox(null);
      return;
    }
    // Measured from the foot a fixed element stands on, read off a fixed probe there, which the
    // keyboard leaves be: Chrome on Android shrinks `innerHeight` with the visible area, which
    // would leave no lift, and on iOS Safari the root's height is the toolbar's small viewport
    // while a fixed element stands on the large one once the toolbar has collapsed, which left the
    // dock under the keyboard's bar of arrows by the toolbar's height.
    const probe = document.createElement("div");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText =
      "position:fixed;left:0;bottom:0;width:0;height:0;visibility:hidden;pointer-events:none";
    document.body.appendChild(probe);
    const measure = () => {
      const foot = probe.getBoundingClientRect().bottom || document.documentElement.clientHeight;
      const next = {
        lift: Math.max(0, Math.round(foot - vv.height - vv.offsetTop)),
        room: Math.round(vv.height),
      };
      setBox((was) => (was?.lift === next.lift && was.room === next.room ? was : next));
      return next;
    };
    // Safari can send its last resize before the keyboard and its bar of arrows have finished
    // rising, or pan the page after it, leaving the dock under the keyboard. So each event is
    // followed frame by frame until the visible area has held still for a few frames.
    let frame = 0;
    let still = 0;
    let last = "";
    let until = 0;
    const follow = () => {
      const now = measure();
      const seen = `${now.lift}:${now.room}`;
      still = seen === last ? still + 1 : 0;
      last = seen;
      frame =
        still < SETTLED_FRAMES || performance.now() < until ? requestAnimationFrame(follow) : 0;
    };
    const update = () => {
      until = performance.now() + FOLLOW_MS;
      still = 0;
      if (!frame) frame = requestAnimationFrame(follow);
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    window.addEventListener("scroll", update);
    window.addEventListener("focusin", update);
    return () => {
      cancelAnimationFrame(frame);
      probe.remove();
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      window.removeEventListener("scroll", update);
      window.removeEventListener("focusin", update);
    };
  }, [active]);
  return box;
}

/** Longer than the settle duration the leaving layer fades over. */
const LEAVE_MS = 600;

/**
 * The capsule's content, cross-faded. When the key changes, what was showing stays on top as a
 * leaving layer that fades and lifts away while the new content fades and settles in beneath it,
 * so there is never a frame with nothing in the capsule. The leaving layer is swapped in before the
 * browser paints, is inert (a field in it cannot take the caret again), and drops its ref so the
 * caller's ref stays on the live content.
 */
function CrossFade({
  contentKey,
  children,
}: {
  contentKey: string | undefined;
  children: ReactNode;
}) {
  const [leaving, setLeaving] = useState<Array<{ id: number; node: ReactNode }>>([]);
  const shown = useRef({ key: contentKey, node: children });
  const serial = useRef(0);
  useLayoutEffect(() => {
    if (shown.current.key !== contentKey) {
      const old = shown.current.node;
      const node = isValidElement(old) ? cloneElement(old, { ref: null } as never) : old;
      serial.current += 1;
      const id = serial.current;
      setLeaving((l) => [...l.slice(-1), { id, node }]);
      // The layer goes when its fade ends; this is the backstop for a tab that is not painting.
      window.setTimeout(() => setLeaving((all) => all.filter((x) => x.id !== id)), LEAVE_MS);
    }
    shown.current = { key: contentKey, node: children };
  });
  return (
    <>
      <div key={contentKey} className="dock-in flex h-full min-w-0 flex-1 items-center">
        {children}
      </div>
      {leaving.map((l) => (
        <div
          key={l.id}
          aria-hidden
          inert
          className="dock-out absolute inset-0 flex items-center"
          onAnimationEnd={(e) => {
            if (e.target === e.currentTarget) setLeaving((all) => all.filter((x) => x.id !== l.id));
          }}
        >
          {l.node}
        </div>
      ))}
    </>
  );
}

interface DockProps {
  /** Names the region for assistive technology. */
  label: string;
  /** Open, the capsule holds a field, the glyph buttons fold away, and the panel rises. */
  open: boolean;
  onClose: () => void;
  /** Below the search field: suggestions, examples. */
  panel?: ReactNode;
  /** Round glyph buttons beside the capsule, in the same glass. They fold away while open. */
  leading?: ReactNode;
  trailing?: ReactNode;
  /** The capsule's content: a DockStatus closed, a DockField open. */
  children: ReactNode;
  /** A key that changes when the capsule's content should cross-fade, such as the page. */
  contentKey?: string;
  /** "fixed" anchors to the foot of the viewport. "inline" draws it in place, for the gallery. */
  placement?: "fixed" | "inline";
  /**
   * Dim the page while open. Off when the field writes into the page itself, as a chat's composer
   * does, so what is being answered stays in view.
   */
  scrim?: boolean;
  /**
   * Called up rather than kept: closed, the dock leaves the page entirely, and opening it brings
   * the field. The site search, opened from the navbar, is one.
   */
  summoned?: boolean;
  /**
   * Closed, the capsule and its buttons leave and only the accessory stands at the foot: a page
   * with nothing to search but something playing (music's player). Opening brings the field back.
   */
  bare?: boolean;
  /**
   * Closed, the capsule is a round button at the trailing end of the foot, the status reduced to
   * its glyph (`DockStatus` `iconOnly`), and opening widens it from there into the field: a page
   * whose search is only a prompt (a Library section, Communities) keeps the foot clear until the
   * reader reaches for it. `"phone"` rests it so on a phone alone, where a status over the page
   * being read crowds the text and repeats what the page's own head says; on a wider screen it
   * stays the status.
   */
  compact?: boolean | "phone";
  /**
   * While a player stands alone in the accessory (a recitation, the music), the capsule gives the
   * player its row: closed, it draws in to a round button at the trailing end, its search glyph
   * alone, and the player fills the rest of the row, as the app's tab bar shrinks beside its mini
   * player. A press widens it into the field as ever. Off where the closed capsule is a prompt
   * to write (a chat's composer), which a round button would hide.
   */
  yields?: boolean;
  /**
   * What the reader is waiting on, said to a screen reader: an answer being written, a page on its
   * way. Said from one status region the dock always holds, since a region that mounts with each
   * wait is one some screen readers skip. Without it, the dock says Loading while a wait held
   * under its DockHost (a sheet's page, a study's verses) is open.
   */
  waiting?: string | undefined;
  className?: string;
}

/**
 * The dock: one bar at the foot of the viewport that says where the reader is and opens into
 * search. A capsule of floating bar glass, a hit and a half tall, sits between round glyph
 * buttons of the same glass. Closed, the capsule is a status: the place, a caption, and a readout
 * led by a progress ring. Open, it holds the field, the glyph buttons fold away so the field takes
 * the width, suggestions follow it, and a scrim dims the page. Escape, the scrim,
 * or focus leaving the dock closes it. On a phone it rides above the keyboard. While a player is
 * all its accessory holds, the closed capsule draws in to a round search button and the player
 * takes the rest of its row (`yields`). No shadow; the glass and its hairline carry the lift.
 */
export function Dock({
  label,
  open,
  onClose,
  panel,
  leading,
  trailing,
  children,
  contentKey,
  placement = "fixed",
  scrim = true,
  summoned = false,
  bare = false,
  compact = false,
  yields = true,
  waiting,
  className,
}: DockProps) {
  const fixed = placement === "fixed";
  const viewport = useVisualViewport(fixed && open);
  const host = useContext(DockHostContext);
  const searching = fixed && open && scrim;
  // The player shares the capsule's row rather than standing over it: open or closed, so the room
  // the page keeps for the dock does not change as the field opens.
  const inline = fixed && yields && !bare && !summoned && Boolean(host?.playerAlone);
  const collapsed = inline && !open;
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const style = viewport
    ? ({
        "--dock-lift": `${viewport.lift}px`,
        "--dock-room": `${viewport.room}px`,
      } as CSSProperties)
    : undefined;

  return (
    <>
      {fixed ? (
        <div
          aria-hidden
          className="dock-scrim"
          data-open={searching}
          onClick={() => close.current()}
        />
      ) : null}
      <section
        aria-label={label}
        data-dock=""
        data-search={searching || undefined}
        data-open={open}
        data-summoned={summoned ? "" : undefined}
        data-bare={bare && !open ? "" : undefined}
        data-compact={compact === true ? "" : undefined}
        data-compact-phone={compact === "phone" ? "" : undefined}
        data-inline-player={inline ? "" : undefined}
        data-collapsed={collapsed ? "" : undefined}
        hidden={summoned && !open}
        className={cn(fixed ? "dock px-page-margin md:px-desk-margin" : "relative", className)}
        style={style}
        onBlur={(e) => {
          // Focus moving to something outside the dock closes it. Focus leaving the window does not.
          const next = e.relatedTarget as Node | null;
          if (open && next && !e.currentTarget.contains(next)) close.current();
        }}
      >
        <span role="status" className="sr-only">
          {waiting ?? (host?.waiting ? UI_COPY.loading : "")}
        </span>
        <div
          className={cn(
            "dock-body flex w-full gap-sm",
            collapsed ? "flex-row items-center" : "flex-col",
            !compact && "mx-auto",
            compact === "phone" && "md:mx-auto",
            searching && "glass-float rounded-sheet p-sm",
          )}
        >
          {/* What the page on screen puts above the capsule (its steps), while nothing else is up. */}
          <div ref={host?.setSlot} className="dock-accessory" hidden={open} />
          <div className={cn("flex items-center", collapsed && "shrink-0")} hidden={bare && !open}>
            {leading !== undefined ? (
              <div className="dock-fold" data-shown={!open && Boolean(leading)} inert={open}>
                {leading}
              </div>
            ) : null}
            {/* Over the page the capsule is floating glass; in the search panel, glass already, it is
                a plain field in the fill. Glass within glass drew the blurred page along its top. */}
            <div
              key={searching ? "field" : "capsule"}
              className={cn(
                "dock-capsule relative flex h-hit-lg items-center rounded-pill",
                searching ? "bg-fill" : "bar-float",
                collapsed ? "w-hit-lg shrink-0" : "min-w-0 flex-1",
              )}
            >
              {searching ? null : <LiquidGlass floating kind="surface" swell />}
              <DockRoundContext.Provider value={collapsed}>
                <DockPhoneRoundContext.Provider value={compact === "phone" && !open}>
                  {searching ? children : <CrossFade contentKey={contentKey}>{children}</CrossFade>}
                </DockPhoneRoundContext.Provider>
              </DockRoundContext.Provider>
            </div>
            {trailing ? (
              <div className="dock-fold dock-fold-end" data-shown={!open} inert={open}>
                {trailing}
              </div>
            ) : null}
          </div>
          {open && panel ? (
            // A press inside the panel keeps the caret in the field, so a phone keeps its keyboard.
            // biome-ignore lint/a11y/noStaticElementInteractions: the options inside are the controls; this only holds focus
            <div className="dock-panel" onMouseDown={(e) => e.preventDefault()}>
              {panel}
            </div>
          ) : null}
        </div>
      </section>
    </>
  );
}

/*
 * The dock's accessory: a slot above the capsule that the page on screen can fill, so a control
 * that belongs to the page (a sura's steps) sits with the dock at the foot rather than taking a
 * row of the page. A DockHost around both the dock and the pages connects them. A player
 * (`DockPlayer`, `DockMiniPlayer`) belongs to the frame rather than the page, so it stays over a
 * sheet raised on the page while the page's own steps give way.
 */
const DockHostContext = createContext<{
  slot: HTMLElement | null;
  setSlot: (el: HTMLElement | null) => void;
  /** A wait is held under the host, for the dock to say. */
  waiting: boolean;
  /** Marks a page's control put in the accessory, for as long as it is there. */
  holdAccessory: () => () => void;
  /** Marks a player put in the accessory (`DockMiniPlayer`), for as long as it is there. */
  holdPlayer: () => () => void;
  /** Everything in the accessory is a player, so the dock may give it the capsule's row. */
  playerAlone: boolean;
} | null>(null);

/** Inside a `DockAccessory`: how a player there marks itself, so the dock knows what it holds. */
const AccessoryPlayerContext = createContext<(() => () => void) | null>(null);

/** The closed capsule has drawn in to a round button beside a player (`Dock` `yields`). */
const DockRoundContext = createContext(false);
/** A capsule round on a phone alone (`Dock` `compact="phone"`): the status draws both, CSS shows one. */
const DockPhoneRoundContext = createContext(false);

/**
 * Where a wait is said aloud: calling it marks one begun and returns its end. A DockHost gives
 * one the dock says; a page sheet outside any gives its own. None means the star speaks for itself.
 */
export const WaitContext = createContext<(() => () => void) | null>(null);

/** Counts what is held through `hold`, each until the function it returns is called. */
function useHeld() {
  const [count, setCount] = useState(0);
  const hold = useCallback(() => {
    setCount((n) => n + 1);
    return () => setCount((n) => n - 1);
  }, []);
  return { count, hold };
}

/** Counts the waits held through `hold`, for the one status region that says them. */
export function useWaits() {
  const { count, hold } = useHeld();
  return { waiting: count > 0, hold };
}

/** Holds a wait open on `hold` for as long as `active` is true. */
export function useHoldWait(hold: (() => () => void) | null, active: boolean) {
  useEffect(() => (active && hold ? hold() : undefined), [active, hold]);
}

/**
 * Connects a dock's accessory slot to whatever is rendered beneath it, and lets the waits beneath
 * it (a sheet's page, a study's verses) be said by the dock's status region.
 */
export function DockHost({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const { waiting, hold } = useWaits();
  const accessories = useHeld();
  const players = useHeld();
  const playerAlone = players.count > 0 && players.count >= accessories.count;
  const value = useMemo(
    () => ({
      slot,
      setSlot,
      waiting,
      holdAccessory: accessories.hold,
      holdPlayer: players.hold,
      playerAlone,
    }),
    [slot, waiting, accessories.hold, players.hold, playerAlone],
  );
  return (
    <DockHostContext.Provider value={value}>
      <WaitContext.Provider value={hold}>{children}</WaitContext.Provider>
    </DockHostContext.Provider>
  );
}

/** Puts its children in the dock's accessory slot, above the capsule, for as long as it is rendered. */
export function DockAccessory({ children }: { children: ReactNode }) {
  const host = useContext(DockHostContext);
  const slot = host?.slot;
  const holdAccessory = host?.holdAccessory;
  useEffect(() => holdAccessory?.(), [holdAccessory]);
  return slot
    ? createPortal(
        <AccessoryPlayerContext.Provider value={host?.holdPlayer ?? null}>
          {children}
        </AccessoryPlayerContext.Provider>,
        slot,
      )
    : null;
}

/**
 * A step back and forward around a control of the page's own, made for the dock's accessory:
 * above the capsule and lower than it, one capsule of the dock's floating glass holding a step,
 * the control and a step, as the app's toolbar groups its items. The steps are links to the
 * neighbors, each a round target filled on hover; a step with nowhere to go is disabled. The
 * control (a selector) shrinks and truncates before the steps leave the row.
 */
export function DockStepper({
  label,
  children,
  previousHref,
  nextHref,
  previousLabel = UI_COPY.previous,
  nextLabel = UI_COPY.next,
  trailing,
}: {
  /** Names the group: "Suras". */
  label: string;
  /** The control between the steps. */
  children: ReactNode;
  /** None means nowhere to go. */
  previousHref?: string | undefined;
  nextHref?: string | undefined;
  previousLabel?: string;
  nextLabel?: string;
  /** A round control of its own after the steps, in the dock's glass: play. */
  trailing?: ReactNode;
}) {
  const stepClass = cn(
    "flex size-full items-center justify-center rounded-pill text-ink-1 hover:bg-fill disabled:opacity-disabled disabled:hover:bg-transparent disabled:hover:text-ink-1",
    focusRing,
  );
  // Each step is a round target at its own size beside the control rather than stretched to fill
  // the row; the fill on hover sits inside the group's glass.
  const step = (href: string | undefined, aria: string, glyph: ReactNode) => (
    <div className="flex size-hit-sm shrink-0 items-center">
      {href ? (
        <a href={href} className={stepClass} aria-label={aria} title={aria}>
          {glyph}
        </a>
      ) : (
        <button type="button" className={stepClass} disabled aria-label={aria}>
          {glyph}
        </button>
      )}
    </div>
  );
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of two steps and a control, not a form
    <div role="group" aria-label={label} className="flex w-full items-center justify-center gap-sm">
      <div className="glass-group bar-float min-w-0">
        <LiquidGlass floating kind="surface" />
        {step(previousHref, previousLabel, <ChevronGlyph className="rotate-180" />)}
        {/* The control gives way to the steps: it shrinks and truncates rather than push them out. */}
        <div className="flex h-hit-sm min-w-0 items-center px-xs">{children}</div>
        {step(nextHref, nextLabel, <ChevronGlyph />)}
      </div>
      {trailing ? (
        <div className="bar-float flex size-hit-sm shrink-0 items-center justify-center rounded-pill">
          <LiquidGlass floating />
          {trailing}
        </div>
      ) : null}
    </div>
  );
}

/**
 * A short mark beside a name, as a player's header sets its facts: a language's two letters
 * (AR, EN) in the instrument face, small and spaced, inside a hairline box.
 */
export function DockMark({ children, label }: { children: ReactNode; label: string }) {
  return (
    <abbr title={label} className="dock-mark">
      {children}
    </abbr>
  );
}

export interface DockStatusProps extends Omit<ComponentProps<"button">, "title"> {
  glyph: ReactNode;
  /** The place, or a prompt when there is no place yet. */
  title: ReactNode;
  caption?: ReactNode;
  /** A mono figure at the trailing end: a count. Reading progress is a DockProgress above it. */
  readout?: ReactNode;
  /** A navigation is in flight: the glyph turns into the tracing star. The dock says the wait. */
  busy?: boolean;
  /** The title is a prompt, as a field's placeholder is, rather than the name of a place. */
  prompt?: boolean;
  /**
   * A magnifier at the trailing end, for a status that names a place: the capsule is also the way
   * into search, and says so without words.
   */
  searchHint?: boolean;
  /**
   * Only the glyph, centered, for a capsule drawn as a round button (`Dock` `compact`). A capsule
   * drawn in beside a player (`Dock` `yields`) is round too, its glyph the magnifier where the
   * status is also the way into search.
   */
  iconOnly?: boolean;
}

/**
 * The closed capsule: a glyph in a 20 slot, the title over its caption, and a mono readout where
 * there is a count. The whole capsule is one button that opens the dock; it draws the accent line
 * round itself on keyboard focus. The open field draws no edge.
 */
export function DockStatus({
  glyph,
  title,
  caption,
  readout,
  busy,
  prompt,
  searchHint,
  iconOnly,
  className,
  type = "button",
  ...rest
}: DockStatusProps) {
  const round = useContext(DockRoundContext);
  const phoneRound = useContext(DockPhoneRoundContext);
  const roundButton = (shown?: string) => (
    <button
      type={type}
      className={cn(
        "flex h-full w-full items-center justify-center rounded-pill text-ink-1 outline-none [&>svg]:size-icon-md",
        shown,
        className,
      )}
      {...rest}
    >
      <span className="flex size-icon-md items-center justify-center" aria-hidden>
        {busy ? (
          <ThinkingStar announce={false} />
        ) : (round || phoneRound) && searchHint ? (
          <SearchGlyph />
        ) : (
          glyph
        )}
      </span>
    </button>
  );
  if (iconOnly || round) return roundButton();
  // Round on a phone, the full status wider: both drawn, so the first paint is the right one.
  const full = (
    <button
      type={type}
      className={cn(
        "flex h-full w-full min-w-0 items-center gap-sm rounded-pill ps-md pe-control-x text-start outline-none",
        phoneRound && "max-md:hidden",
        className,
      )}
      {...rest}
    >
      <span
        className="flex size-icon-md shrink-0 items-center justify-center text-ink-2"
        aria-hidden
      >
        {busy ? <ThinkingStar announce={false} /> : glyph}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={cn("truncate", prompt ? "text-body text-ink-3" : "text-label text-ink-1")}>
          {title}
        </span>
        {caption ? <span className="text-caption truncate text-ink-3">{caption}</span> : null}
      </span>
      {readout !== undefined ? (
        <span className="text-caption shrink-0 tabular-nums text-ink-3">{readout}</span>
      ) : null}
      {searchHint ? (
        <span className="dock-hint flex size-icon-md shrink-0 items-center justify-center text-ink-3">
          <SearchGlyph />
        </span>
      ) : null}
    </button>
  );
  if (!phoneRound) return full;
  return (
    <>
      {roundButton("md:hidden")}
      {full}
    </>
  );
}

interface DockProgressProps {
  /** 0 to 1: how far through the place the reader is. */
  progress: number;
  /** How a screen reader hears it: "Verse 30 of 286". */
  label: string;
  /**
   * Sized to the line it sits in rather than to a glyph: a notch under the text's size, so it
   * stands with a caption ("The Heifer · 12/286") instead of towering over it.
   */
  inline?: boolean;
  className?: string;
}

/**
 * Reading progress as a small ring, a glyph's size, or the size of the text it follows (`inline`):
 * the accent arc runs round from the top over a hairline track. It leads the documents' selector
 * above the dock and follows a page's name in its bar. It says where the reader is; it is not a
 * control.
 */
export function DockProgress({ progress, label, inline = false, className }: DockProgressProps) {
  const p = Math.min(1, Math.max(0, progress));
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox="0 0 20 20"
      className={cn("dock-ring shrink-0", inline ? "dock-ring-inline" : "size-icon-sm", className)}
    >
      <title>{label}</title>
      <circle cx="10" cy="10" r="8" className="dock-ring-track" />
      <circle
        cx="10"
        cy="10"
        r="8"
        pathLength={1}
        className="dock-ring-fill"
        style={{ "--dock-progress": p } as CSSProperties}
      />
    </svg>
  );
}

/**
 * The capsule while a place is on its way: the tracing star at the center, where the status will
 * be. It says the bar is waiting, not stuck. The dock's status region says the wait aloud, so the
 * star keeps quiet. It is still the way into search: a tap opens the field.
 */
export function DockLoading({
  className,
  type = "button",
  "aria-label": label = "Loading. Search",
  ...rest
}: ComponentProps<"button">) {
  return (
    <button
      type={type}
      aria-label={label}
      aria-busy
      className={cn(
        "flex h-full w-full items-center justify-center rounded-pill outline-none",
        className,
      )}
      {...rest}
    >
      <ThinkingStar announce={false} />
    </button>
  );
}

type DockButtonProps<T extends ElementType = "button"> = {
  as?: T;
  /** Required: a glyph carries no text of its own. */
  "aria-label": string;
  children: ReactNode;
  className?: string;
} & Omit<ComponentProps<T>, "as" | "children" | "className">;

/** A round glyph button in the dock's glass, as tall as the capsule. Color is the whole hover. */
export function DockButton<T extends ElementType = "button">({
  as,
  className,
  children,
  ...rest
}: DockButtonProps<T>) {
  const Tag = (as ?? "button") as ElementType;
  return (
    <Tag
      {...(Tag === "button" ? { type: "button" } : {})}
      className={cn(
        "bar-float inline-flex size-hit-lg shrink-0 items-center justify-center rounded-pill text-ink-1 [&>svg]:size-icon-md",
        focusRing,
        className,
      )}
      {...rest}
    >
      <LiquidGlass floating />
      {children}
    </Tag>
  );
}

interface DockToggleProps extends Omit<ComponentProps<"button">, "children"> {
  pressed: boolean;
  glyph: ReactNode;
  /** The setting's name, for assistive technology and the tip: the glyph and its color say the rest. */
  label: string;
}

/**
 * A setting beside the capsule that is on or off: a round glyph button the capsule's height,
 * prominent glass while it is on and the dock's glass while it is off, so the state reads at a
 * glance. Color and the glass's light are the whole hover, as for DockButton.
 */
export function DockToggle({ pressed, glyph, label, title, className, ...rest }: DockToggleProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={label}
      title={title ?? label}
      className={cn(
        "choice inline-flex size-hit-lg shrink-0 items-center justify-center rounded-pill [&>svg]:size-icon-md",
        pressed ? "glass-prominent" : "bar-float text-ink-2 hover:text-ink-1",
        focusRing,
        className,
      )}
      {...rest}
    >
      <LiquidGlass floating chosen={pressed} />
      {glyph}
    </button>
  );
}

/**
 * The options below the field, as one listbox the field points into. Chips keep to a single
 * row that scrolls sideways, so a long list never stacks up over the page; `stack` puts result
 * rows one to a line instead.
 */
export function DockOptions({
  stack = false,
  className,
  ...rest
}: ComponentProps<"div"> & { stack?: boolean }) {
  return (
    <div
      role="listbox"
      className={cn(
        stack ? "flex flex-col gap-xs" : "scroll-quiet flex gap-xs overflow-x-auto",
        className,
      )}
      {...rest}
    />
  );
}

interface DockChipOptionProps extends ComponentProps<"a"> {
  href: string;
  /** The option Enter would choose: the accent border. */
  selected?: boolean;
  /** Where it is, after the name in the quieter ink: "Sura 24", "Appendix 8". */
  meta?: ReactNode;
  /** Its place in the row, so the chips rise in one after another rather than all at once. */
  order?: number;
}

/**
 * An option above the open dock as a small floating chip: a `ChipLink` on the dock's glass, as
 * wide as what it names, one of the listbox's options, reached by the arrow keys and bordered in
 * the accent while marked.
 */
export function DockChipOption({
  selected,
  meta,
  order = 0,
  className,
  style,
  children,
  ...rest
}: DockChipOptionProps) {
  const ref = useRef<HTMLAnchorElement>(null);
  // The marked option is kept in view as the arrow keys move it along the row.
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selected]);
  return (
    <ChipLink
      variant="glass"
      ref={ref}
      role="option"
      aria-selected={selected}
      tabIndex={-1}
      className={cn("dock-option dock-option-in [&>svg]:shrink-0", className)}
      style={{ "--dock-order": order, ...style } as CSSProperties}
      {...rest}
    >
      {children}
      {/* Where the two do not fit, where it is gives way before its name. */}
      {meta ? <span className="min-w-0 shrink-999 truncate text-ink-3">{meta}</span> : null}
    </ChipLink>
  );
}

/**
 * A row of actions floating in glass at a point on the page, as a menu floats: centered on the
 * point and just above it, fading in. For a verse in Reading, where there is no card to hold its
 * actions: over the line the pointer is on, at the pointer. The pointer may travel onto it.
 */
export function FloatingBar({
  ref,
  x,
  y,
  label,
  children,
  onPointerEnter,
  onPointerLeave,
}: {
  /** The bar's own box, for a caller that follows the pointer on its way to it. */
  ref?: Ref<HTMLDivElement>;
  x: number;
  y: number;
  /** Names the group: "Verse 2:255". */
  label: string;
  children: ReactNode;
  onPointerEnter?: PointerEventHandler<HTMLDivElement>;
  onPointerLeave?: PointerEventHandler<HTMLDivElement>;
}) {
  return createPortal(
    // biome-ignore lint/a11y/useSemanticElements: a group of a verse's actions, not a form
    <div
      ref={ref}
      role="group"
      aria-label={label}
      className="verse-float glass-float h-hit-sm"
      style={{ left: x, top: y }}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      <LiquidGlass floating kind="surface" />
      {children}
    </div>,
    document.body,
  );
}

/**
 * One of the mini player's glyph controls (`DockMiniPlayer`): a round target in the first ink, the
 * second on hover, its glyph alone with its label for the name. Given to a control a caller sets
 * among them (`choice`), so it is drawn as its neighbors are.
 */
export function DockMiniControl({
  label,
  className,
  children,
  type = "button",
  ...rest
}: Omit<ComponentProps<"button">, "aria-label" | "title"> & { label: string }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        "flex size-hit-sm shrink-0 items-center justify-center rounded-pill text-ink-1 hover:text-ink-2",
        focusRing,
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

/**
 * Music's mini player, above the dock, as Apple Music sets one over its tab bar, or beside the
 * dock's capsule drawn in to a round button where it is all the accessory holds (`Dock` `yields`),
 * as the app's tab bar shrinks beside its own: one capsule of the dock's floating glass holding
 * the track's artwork, its title with who it is by beneath, and at its trailing end the track
 * before (on a desk), play or pause, and the track after, glyphs alone. A press anywhere but those opens the full player (`onOpen`). A hairline along its foot fills as
 * the track goes, in the first ink. With `onStop`, a small x on a gray dot floats over its top trailing
 * corner, as the system marks a thing that can be put away, and ends the music. A recitation takes it
 * too: a verse for the track, the reciter for who it is by, their language's letters boxed before
 * the name (`mark`), and its reciter menu before the steps (`choice`), as the app's bar holds it.
 */
export function DockMiniPlayer({
  artwork,
  title,
  subtitle,
  mark,
  choice,
  paused,
  loading,
  progress,
  onOpen,
  onToggle,
  onPrevious,
  onNext,
  previousLabel = UI_COPY.previous,
  nextLabel = UI_COPY.next,
  onStop,
  stopLabel = UI_COPY.stopMusic,
}: {
  artwork: ReactNode;
  title: string;
  subtitle: string;
  /** Boxed before the subtitle: a reciter's language (`DockMark`). */
  mark?: ReactNode;
  /** A control of what plays, before the steps and play, drawn as they are (`DockMiniControl`): a
   * recitation's reciter menu. */
  choice?: ReactNode;
  paused: boolean;
  /** The file is still coming or seeking: the play glyph turns into the tracing star. */
  loading?: boolean | undefined;
  /** How far through, 0 to 1. */
  progress: number;
  onOpen: () => void;
  onToggle: () => void;
  onPrevious: () => void;
  onNext: () => void;
  /** What the steps say they do: the item before and after unless told (a recording skips). */
  previousLabel?: string;
  nextLabel?: string;
  /** Ends what plays: the mini player goes with it. */
  onStop?: () => void;
  /** What the x says it ends: the music unless told. */
  stopLabel?: string;
}) {
  // In a dock's accessory, it says it is there, so the dock can give it the capsule's row.
  const holdPlayer = useContext(AccessoryPlayerContext);
  useEffect(() => holdPlayer?.(), [holdPlayer]);
  return (
    // biome-ignore lint/a11y/useSemanticElements: a player's controls, not a form
    <div
      role="group"
      aria-label={UI_COPY.nowPlaying}
      data-dock-player=""
      className="dock-mini-player relative w-full"
    >
      <div className="bar-float relative h-hit w-full rounded-pill">
        <LiquidGlass floating kind="surface" />
        {/* The glass reaches past the capsule, so what is clipped to it lies inside. */}
        <div className="relative flex size-full items-center gap-xs overflow-hidden rounded-pill ps-xs pe-xs">
          <button
            type="button"
            onClick={onOpen}
            aria-haspopup="dialog"
            aria-label={UI_COPY.openPlayer(title, subtitle)}
            className={cn(
              "flex min-w-0 flex-1 items-center gap-sm rounded-pill text-start",
              focusRing,
            )}
          >
            {artwork}
            <span className="flex min-w-0 flex-col">
              <span className="text-label-sm truncate text-ink-1">{title}</span>
              <span className="text-caption flex min-w-0 items-center gap-xs text-ink-3">
                {mark}
                <span className="truncate">{subtitle}</span>
              </span>
            </span>
          </button>
          {choice}
          <DockMiniControl label={previousLabel} onClick={onPrevious} className="max-md:hidden">
            <BackwardGlyph />
          </DockMiniControl>
          <DockMiniControl label={paused ? UI_COPY.play : UI_COPY.pause} onClick={onToggle}>
            {loading ? <ThinkingStar announce={false} /> : paused ? <PlayGlyph /> : <PauseGlyph />}
          </DockMiniControl>
          <DockMiniControl label={nextLabel} onClick={onNext}>
            <ForwardGlyph />
          </DockMiniControl>
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-hairline bg-fill">
            <span
              className="block h-full bg-ink-1"
              style={{ width: `${Math.min(1, Math.max(0, progress)) * 100}%` }}
            />
          </span>
        </div>
      </div>
      {onStop ? (
        // Outside the capsule, which clips: over its top trailing corner, as the system's delete
        // badge (`DismissBadge`).
        <DismissBadge aria-label={stopLabel} title={stopLabel} onClick={onStop} />
      ) : null}
    </div>
  );
}
