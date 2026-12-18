"use client";

import { FloatingBar, markVerse, PAIR_OF } from "@ws/reader";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { onTheWay, type Point } from "../../lib/reader/aim";
import { useOverlay } from "../../lib/reader/overlay";
import { VerseActions } from "./verse-actions";
import { useVerseSelection } from "./verse-selection";

/** How long the actions wait once the pointer leaves, so it can cross the gap onto them. */
const LINGER_MS = 180;
/** The give around the actions for a pointer on its way to them. */
const SLACK = 8;
/** The actions keep this far from the window's sides, so a verse at the edge keeps them whole. */
const EDGE = 96;

interface Hovered {
  id: string;
  /** The text the pointer is in: the book's own, or one set beside it, by its paragraph. */
  part: Element | null;
  verse: number;
  x: number;
  y: number;
  /** Chosen with a click or a tap: it stays until another press, Escape or a scroll. */
  pinned?: boolean;
}

/** Where on a verse a press or the pointer is: its line's top, at the press, kept off the sides. */
function placeOf(el: HTMLElement, clientX: number, clientY: number) {
  // A verse runs over several lines, each its own box.
  const lines = [...el.getClientRects()];
  const line = lines.find((r) => clientY >= r.top && clientY <= r.bottom) ?? lines[0];
  if (!line) return null;
  return { x: Math.min(Math.max(clientX, EDGE), window.innerWidth - EDGE), y: line.top };
}

/**
 * Reading's verse actions, where there is no card to hold them: the card's own row (recite, copy,
 * bookmark, ask, about) floating in glass over a verse's line, the verse highlighted (`data-hovered`).
 * A click or a tap on a verse's words focuses it: its actions come up over the line pressed, at
 * the press, and stay until a press elsewhere, Escape or a scroll; a touch screen reaches them
 * this way. Under a mouse pointer they also come up as it passes, and go once it leaves both the
 * verse and them. On its way from the verse to them the pointer crosses other verses' lines, the
 * foot of the line above at the least: there the verse stays (`onTheWay`), and gives way to the
 * verse beneath the pointer only once the pointer rests. A press on the verse number (its sheet) or a footnote's mark, and a press that
 * ends selecting words, do what they did. The actions go as a sheet rises over the lines, so one
 * they raised is never beneath them. While verses are being chosen, every verse is offered
 * to the choosing (`VerseSelection`), a press on one chooses it, the chosen are highlighted
 * (`data-chosen`), and no actions float.
 */
export function ReadingActions({
  chapter,
  verses,
  children,
}: {
  chapter: number;
  verses: Array<{ verse: number; text: string; href: string }>;
  children: ReactNode;
}) {
  const [hovered, setHovered] = useState<Hovered | null>(null);
  const selection = useVerseSelection();
  const choosing = Boolean(selection?.selecting);
  const offer = selection?.offer;
  const chosen = selection?.chosen;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keep = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  // The actions, and where the pointer last was on their verse: the two ends of its way to them.
  const bar = useRef<HTMLDivElement>(null);
  const from = useRef<Point | null>(null);
  /** What the pointer is over takes the verse's place, or nothing does, once it has rested there. */
  const settle = useCallback(
    (next: Hovered | null, at: Point) => {
      keep();
      timer.current = setTimeout(() => {
        if (next) from.current = at;
        setHovered((h) => (h?.pinned ? h : next));
      }, LINGER_MS);
    },
    [keep],
  );
  const leave = useCallback((at: Point) => settle(null, at), [settle]);

  // The verse hovered is highlighted while its actions are up, in every text it is set in.
  const hoveredId = hovered?.id;
  useLayoutEffect(() => {
    const el = hoveredId ? document.getElementById(hoveredId) : null;
    if (!el) return;
    markVerse(el, "data-hovered", true);
    return () => markVerse(el, "data-hovered", false);
  }, [hoveredId]);

  // A scroll moves the line from under the actions: they go, and come again on the next move.
  useEffect(() => {
    if (!hovered) return;
    const lower = () => setHovered(null);
    document.addEventListener("scroll", lower, { passive: true, capture: true });
    return () => document.removeEventListener("scroll", lower, { capture: true });
  }, [hovered]);

  // A sheet rising over the lines (the verse's own, from About; the chat, from Ask) would rise
  // beneath the actions, which float above every sheet: they go as it comes.
  const sheets = useOverlay().stack.length;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the count is the event, not a value read
  useEffect(() => setHovered(null), [sheets]);

  // A focused verse lets go on a press anywhere but on it or its actions, and on Escape.
  const pinned = Boolean(hovered?.pinned);
  useEffect(() => {
    if (!pinned) return;
    const away = (e: PointerEvent) => {
      const at = e.target as Element;
      if (at.closest(".verse-float") || at.closest("[data-hovered]")) return;
      setHovered(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setHovered(null);
    };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [pinned]);

  useEffect(() => keep, [keep]);

  // While verses are being chosen, each verse here can be, by its words as Copy takes them.
  const offered = useMemo(
    () => (choosing ? JSON.stringify(verses.map((v) => [`${chapter}:${v.verse}`, v.text])) : ""),
    [chapter, choosing, verses],
  );
  useEffect(() => {
    if (!offer || !choosing) return;
    setHovered(null);
    const releases = (JSON.parse(offered) as Array<[string, string]>).map(([key, text]) =>
      offer({ key, text }),
    );
    return () => {
      for (const release of releases) release();
    };
  }, [offer, choosing, offered]);

  // The chosen verses highlighted, as a chosen card is.
  useEffect(() => {
    if (!choosing || !chosen?.size) return;
    const marked = [...chosen.keys()].flatMap((key) => {
      const el = document.getElementById(key);
      return el?.classList.contains("book-verse") ? [el] : [];
    });
    for (const el of marked) markVerse(el, "data-chosen", true);
    return () => {
      for (const el of marked) markVerse(el, "data-chosen", false);
    };
  }, [choosing, chosen]);

  const byVerse = useMemo(() => new Map(verses.map((v) => [v.verse, v])), [verses]);
  const shown = hovered ? byVerse.get(hovered.verse) : undefined;
  /**
   * A verse's element as the one hovered, its actions placed for a pointer at `at`. In a text set
   * beside the book the element names its verse (`PAIR_OF`), and the actions come up over the
   * line the pointer is on there.
   */
  const hoverOf = (el: HTMLElement, at: Point): Hovered | null => {
    const id = el.id || el.getAttribute(PAIR_OF) || "";
    const verse = Number(id.split(":")[1]);
    const place = byVerse.has(verse) ? placeOf(el, at.x, at.y) : null;
    return place ? { id, part: el.parentElement, verse, ...place } : null;
  };

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: each verse's number is its keyboard way to the same actions, in its sheet
    // biome-ignore lint/a11y/noStaticElementInteractions: a press on the words focuses them; the verse number stays the control
    <div
      data-choosing={choosing || undefined}
      onClick={(e) => {
        if (choosing) return;
        const at = e.target as Element;
        if (at.closest("a, button")) return;
        const selection = window.getSelection();
        if (selection && !selection.isCollapsed) return;
        const el = at.closest<HTMLElement>(".book-verse");
        const pressed = el ? hoverOf(el, { x: e.clientX, y: e.clientY }) : null;
        if (!pressed) return;
        keep();
        setHovered({ ...pressed, pinned: true });
      }}
      onPointerMove={(e) => {
        if (choosing || e.pointerType !== "mouse" || hovered?.pinned) return;
        // On the actions, or the menu one of them opened over the lines beneath: the verse they
        // belong to stays, and the menu with it.
        if ((e.target as Element).closest(".verse-float")) return keep();
        const at = { x: e.clientX, y: e.clientY };
        const el = (e.target as Element).closest<HTMLElement>(".book-verse");
        if (
          el &&
          hovered &&
          el.parentElement === hovered.part &&
          (el.id || el.getAttribute(PAIR_OF)) === hovered.id
        ) {
          from.current = at;
          return keep();
        }
        const next = el ? hoverOf(el, at) : null;
        // On its way to the actions, over the lines between: their verse stays while it moves.
        const box = hovered ? bar.current?.getBoundingClientRect() : undefined;
        if (box && from.current && onTheWay(at, from.current, box, SLACK)) return settle(next, at);
        if (!el) {
          if (hovered) leave(at);
          return;
        }
        keep();
        if (!next) return;
        from.current = at;
        setHovered(next);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse" && !hovered?.pinned) leave({ x: e.clientX, y: e.clientY });
      }}
    >
      {children}
      {hovered && shown && !choosing ? (
        <FloatingBar
          ref={bar}
          x={hovered.x}
          y={hovered.y}
          label={`Verse ${hovered.id}`}
          onPointerEnter={keep}
          onPointerLeave={(e) => leave({ x: e.clientX, y: e.clientY })}
        >
          <VerseActions chapter={chapter} verse={shown.verse} text={shown.text} href={shown.href} />
        </FloatingBar>
      ) : null}
    </div>
  );
}
