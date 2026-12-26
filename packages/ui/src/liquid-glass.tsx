"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

type Kit = typeof import("./liquid-glass-kit.ts");

/*
 * The engine is one chunk, fetched when the first glass is on the page and the browser is idle, so
 * no page waits for it. Until it is here, and for good where it cannot or should not draw (no
 * WebGL2, reduced transparency, forced colors), every host keeps the glass the stylesheet gives it.
 */
let kit: Kit | null = null;
let asked = false;
const waiting = new Set<() => void>();

const subscribe = (heard: () => void) => {
  waiting.add(heard);
  return () => {
    waiting.delete(heard);
  };
};

function load() {
  if (asked) return;
  asked = true;
  const plain = "(prefers-reduced-transparency: reduce), (forced-colors: active)";
  if (window.matchMedia(plain).matches) return;
  const fetchKit = () => {
    import("./liquid-glass-kit.ts")
      .then((loaded) => {
        if (!loaded.getGlassEngine()) return;
        kit = loaded;
        document.documentElement.dataset.liquidGlass = "";
        for (const heard of waiting) heard();
      })
      // A chunk that never arrives leaves the stylesheet's glass, which is whole on its own.
      .catch(() => {});
  };
  if ("requestIdleCallback" in window) window.requestIdleCallback(fetchKit, { timeout: 1500 });
  else setTimeout(fetchKit, 200);
}

/** The engine's parts once they are here, else null. Asking is what fetches them. */
export function useLiquidGlass(): Kit | null {
  useEffect(load, []);
  return useSyncExternalStore(
    subscribe,
    () => kit,
    () => null,
  );
}

/*
 * Glass inside a capsule of glass lies in it with none of its own (`glass-group`), and a page
 * sheet's bar is already glass, which its controls stand on.
 */
const INSIDE_GLASS = ".glass-group, .page-sheet-bar";
/*
 * A page's own bar, under the navbar, is no capsule: its controls stand bare and each takes glass
 * of its own under the pointer, which the engine draws once the control wears a fill. A panel
 * the bar opens keeps the stylesheet's.
 */
const BARE_BAR = '.page-sheet[data-presentation="page"] .page-sheet-bar';

/* A floating card's own optics, the kit's: the rim draws the page toward the middle, with a faint line inside. */
const PANEL_OPTICS = {
  bendMode: "radial",
  borderColor: "black",
  borderAlpha: 0.06,
  borderWidth: 0.95,
  saturation: 1.5,
  bendDepth: 0.7,
  bendCurve: 12,
  dispersion: 0,
  light: 0,
  shadow: 0,
  dark: { tint: 0.62, borderColor: "white", borderAlpha: 0.14 },
} as const;

/* A lift that stays soft on a dark page, where the engine's full shadow reads as a black ring. */
const LIFT = { shadow: 0.6 } as const;
/* In a row that scrolls, a lift close enough to lie inside the room the row keeps for it. */
const ROW_LIFT = {
  shadow: 0.7,
  shadowSoftness: 0.3,
  shadowOffset: 0.25,
  shadowFlush: true,
} as const;
/* The shade inside a rim gives a colored fill its depth; on a pale one it reads as gray and pressed in. */
const PALE = { inner: 0.15, fresnel: 0.5, reflection: 0.4, caustic: 0 } as const;

/* The rim keeps one light. Leaning to the pointer, every ring on the page turned as it moved. */
const HELD_LIGHT = { cursorLight: false } as const;

const KIND = {
  /** Swells under the pointer and gives under a press; a label reads over a line of text. */
  control: { tint: 0.7, blur: 5, swell: true },
  /** A control's glass held still: a mark, the send glyph inside a field. */
  still: { tint: 0.7, blur: 5, swell: false },
  /**
   * A capsule that holds words of its own (the dock, a notification): heavier frost. Never
   * anything tall, since the engine deepens a rim with its host's height.
   */
  surface: { tint: 0.8, blur: 10, swell: false },
  /** A card that floats (a menu, a popover). A card in the page is the stylesheet's glass. */
  panel: { tint: 0.85, blur: 12, swell: false },
} as const;
/* A choice made, floating: the same glass, stained in its host's fill deep enough for the fill's own ink. */
const CHOSEN = { tint: 0.94, blur: 5 };

/* A fill that covers what is behind it, which the engine can paint over a picture too. */
const SOLID = ".glass-tinted, .glass-prominent";

export interface LiquidGlassProps {
  /**
   * The host floats over the page (the dock, a menu, a notification), so its glass is clear and
   * bends what passes beneath. Glass in the page is painted in its host's own color: it lies on a
   * flat one, with nothing to bend, and clear glass pictures the page for each host and again as
   * things move under it, which for a page of controls cost whole frames of a scroll.
   */
  floating?: boolean;
  /** The choice made, where that changes: the glass takes the fill its host wears for it. */
  chosen?: boolean | undefined;
  /** What it is: a `control` unless it holds still, or holds words of its own. */
  kind?: keyof typeof KIND;
  /** A surface that is itself one press (the dock's capsule) swells as a control does. */
  swell?: boolean;
  /**
   * The ancestor that is pressed, by its selector, where the host is only a mark on it (`OpenMark`):
   * the glass answers the pointer anywhere over that.
   */
  within?: string;
}

/** Where the host stands and what it wears, which the glass answers to. */
interface Place {
  row: boolean;
  solid: boolean;
}

/**
 * Turns the element it is first in into liquid glass: the engine draws the body, its rim and its
 * lift behind the host's content, swells under the pointer and gives under a press, and where it
 * floats bends the page beneath it. The host keeps its own element, its classes and its name; its
 * glass classes are the look before the engine draws and wherever it does not. It is placed inside
 * a primitive, never by a page, and never on a card a shelf holds by the hundred.
 */
export function LiquidGlass({
  floating = false,
  chosen = false,
  kind = "control",
  swell,
  within,
}: LiquidGlassProps) {
  const mark = useRef<HTMLSpanElement>(null);
  // Kept past the mark, which the glass replaces, for when the effect runs again.
  const held = useRef<HTMLElement | null>(null);
  const glass = useLiquidGlass();
  const [place, setPlace] = useState<Place | null>(null);

  useEffect(() => {
    const host = mark.current?.parentElement ?? held.current;
    if (!glass || !host) return;
    const bare = host.closest(BARE_BAR) && !host.closest(".popover");
    if (!bare && host.parentElement?.closest(INSIDE_GLASS)) return;
    // Over a picture, a fill it shows through: the stylesheet's blur is its glass.
    if (host.closest(".on-media") && !host.matches(SOLID)) return;
    held.current = host;
    host.dataset.glassHost = "";
    setPlace({ row: Boolean(host.closest(".rail, .bricks")), solid: host.matches(SOLID) });
    // An entrance moves and scales the host; the glass looks again once it has come to rest.
    const rest = (event: Event) => {
      if (event.target === host) host.dispatchEvent(new Event("glass-measure"));
    };
    host.addEventListener("animationend", rest);
    return () => {
      host.removeEventListener("animationend", rest);
      delete host.dataset.glassHost;
    };
  }, [glass]);

  if (!glass || !place) return <span ref={mark} hidden />;
  const look = chosen && floating ? { ...KIND[kind], ...CHOSEN } : KIND[kind];
  const lift = place.row ? ROW_LIFT : LIFT;
  const colored = floating || chosen || place.solid;
  return (
    <glass.GlassLayer
      material={floating ? "clear" : "tinted"}
      tint={look.tint}
      blur={look.blur}
      swell={swell ?? look.swell}
      // A mark is not held and dragged: the card or the row under it is.
      {...(within ? { trigger: within, pull: false } : {})}
      optics={{
        ...HELD_LIGHT,
        ...(kind === "panel" ? PANEL_OPTICS : { ...lift, ...(colored ? {} : PALE) }),
      }}
    />
  );
}
