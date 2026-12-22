"use client";

import { Button, cn, Popover } from "@ws/ui";
import {
  Fragment,
  type KeyboardEvent,
  memo,
  type PointerEvent,
  type ReactNode,
  type SyntheticEvent,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useGlanceReport } from "./gloss.tsx";

interface WordRowWord {
  arabic: string;
  transliterated?: string | undefined;
  /** The word's meaning where it stands, in the reader's language of study. */
  gloss: string;
}

interface WordRowProps {
  /** Names the row: "Verse 2:255, word by word". */
  "aria-label": string;
  words: readonly WordRowWord[];
  /** The word being studied now, marked in the wash. */
  selected?: number | null | undefined;
  /** Other words marked the same way, by index: the words a root's sheet is about. */
  marked?: readonly number[] | undefined;
  /** A glance at a word, shown beside it on hover with a pointer or on keyboard focus. */
  glance?: ((index: number) => ReactNode) | undefined;
  /** A word chosen with a click, a tap, Enter or Space. */
  onChoose?: ((index: number, tile: HTMLElement) => void) | undefined;
  /** "center" for a line set apart, such as the Basmalah heading a sura. */
  alignment?: "leading" | "center" | undefined;
  /**
   * "tiles" sets each word over its transliteration and gloss; "line" sets the Arabic as the
   * verse's own line, each word a button, and leaves the gloss to the glance.
   */
  layout?: "tiles" | "line" | undefined;
  /** Tiles set each word's transliteration between its Arabic and its gloss; the glance has it always. */
  transliteration?: boolean | undefined;
  className?: string | undefined;
}

/** A pointer resting this long opens the first glance; moving to a neighbor then opens at once. */
const GLANCE_DELAY = 32;
/** Leaving a word waits this long before closing, so crossing the gap to the next keeps it open. */
const GLANCE_LINGER = 90;

/** The word a row's event came from, by its place in the verse, and its element. */
function wordAt(e: SyntheticEvent): { i: number; el: HTMLElement } | null {
  const el = (e.target as Element).closest<HTMLElement>("[data-i]");
  return el && e.currentTarget.contains(el) ? { i: Number(el.dataset.i), el } : null;
}

/**
 * A verse word by word, in the Arabic's own order from the right. As tiles, each word is the
 * Arabic over its gloss (and its transliteration between them, where the reader shows
 * transliteration); as a line, the Arabic as the verse sets it, wrapping as text does, the gloss in
 * the glance. A word has no fill of its own: it is a button whose Arabic takes the accent under the
 * pointer and while its glance is open, and a tile grows a little under the pointer; the word
 * being studied takes the accent wash. The row is one stop for the tab key, and the arrow
 * keys move through it as the script runs, Home and End to its ends. With a pointer, resting on a
 * word opens a glance above it after a moment, and neighbors open at once while one is open; a
 * keyboard focus opens it too, and Escape puts it away. A row draws again only when what it is
 * handed changes, so a word opened elsewhere on the page leaves every other verse as it was.
 *
 * A long sura draws thousands of words, so a word is a button with one class and no handlers of
 * its own: the row listens for all of them and finds the word by its `data-i`, and the styles
 * reach its parts by their place (styles.css).
 */
export const WordRow = memo(function WordRow({
  words,
  selected = null,
  marked,
  glance,
  onChoose,
  alignment = "leading",
  layout = "tiles",
  transliteration = false,
  className,
  ...rest
}: WordRowProps) {
  const row = useRef<HTMLFieldSetElement>(null);
  const tileAt = (i: number) => row.current?.querySelector<HTMLElement>(`[data-i="${i}"]`) ?? null;
  const [stop, setStop] = useState(selected ?? 0);
  const [shown, setShown] = useState<number | null>(null);
  const timer = useRef(0);
  const warm = useRef(false);
  // The word under the pointer, so moving across its own parts does not start its glance again.
  const hovered = useRef<number | null>(null);
  // Whether the press that clicks was a finger or a pen rather than a mouse or a key: nothing
  // hovers on a touch screen, so there a first tap opens the glance and a second chooses.
  const touch = useRef(false);
  const [tapped, setTapped] = useState(false);
  const glanceId = useId();

  useEffect(() => {
    if (selected !== null) setStop(selected);
  }, [selected]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // The verse marks the glanced word's gloss in its English while the glance is open.
  const report = useGlanceReport();
  useEffect(() => {
    report?.(shown === null ? null : (words[shown]?.gloss ?? null));
  }, [report, shown, words]);

  const show = useCallback(
    (i: number, now: boolean) => {
      if (!glance) return;
      window.clearTimeout(timer.current);
      if (now || warm.current) {
        warm.current = true;
        setShown(i);
      } else
        timer.current = window.setTimeout(() => {
          warm.current = true;
          setShown(i);
        }, GLANCE_DELAY);
    },
    [glance],
  );
  const hide = useCallback((now = false) => {
    window.clearTimeout(timer.current);
    const put = () => {
      warm.current = false;
      setShown(null);
      setTapped(false);
    };
    if (now) put();
    else timer.current = window.setTimeout(put, GLANCE_LINGER);
  }, []);

  const move = (i: number) => {
    const n = Math.min(Math.max(i, 0), words.length - 1);
    setStop(n);
    tileAt(n)?.focus();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLFieldSetElement>) => {
    // The row runs right to left, so the left arrow is the next word.
    if (e.key === "ArrowLeft") move(stop + 1);
    else if (e.key === "ArrowRight") move(stop - 1);
    else if (e.key === "Home") move(0);
    else if (e.key === "End") move(words.length - 1);
    else if (e.key === "Escape" && shown !== null) hide(true);
    else return;
    e.preventDefault();
  };

  const onClick = (e: SyntheticEvent) => {
    const at = wordAt(e);
    if (!at) return;
    setStop(at.i);
    // A first tap on a word glances at it; a second, on the same word, chooses it.
    if (touch.current && glance && shown !== at.i) {
      show(at.i, true);
      setTapped(true);
      return;
    }
    hide(true);
    onChoose?.(at.i, at.el);
  };

  // A glance a tap opened goes when a tap lands anywhere but its row, as nothing hovers away.
  useEffect(() => {
    if (!tapped) return;
    const away = (e: Event) => {
      if (!row.current?.contains(e.target as Node)) hide(true);
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [tapped, hide]);
  const onPointerOver = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const at = wordAt(e);
    if (!at || at.i === hovered.current) return;
    hovered.current = at.i;
    show(at.i, false);
  };
  // Leaving a word for the gap, or for the next word, waits; the next word's own over cancels it.
  const onPointerOut = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const from = wordAt(e);
    if (!from || from.el.contains(e.relatedTarget as Node | null)) return;
    hovered.current = null;
    hide();
  };
  const onFocus = (e: SyntheticEvent) => {
    const at = wordAt(e);
    if (!at) return;
    setStop(at.i);
    if (at.el.matches(":focus-visible")) show(at.i, true);
  };

  // Moving the glance changes only the old and new buttons, even in a long verse.
  const anchor = shown === null ? null : tileAt(shown);
  useLayoutEffect(() => {
    if (!anchor) return;
    anchor.dataset.shown = "true";
    anchor.setAttribute("aria-describedby", glanceId);
    return () => {
      delete anchor.dataset.shown;
      anchor.removeAttribute("aria-describedby");
    };
  }, [anchor, glanceId]);

  const buttons = useMemo(() => {
    const tile = (w: WordRowWord, i: number) => {
      const studied = i === selected || Boolean(marked?.includes(i));
      return (
        <button
          key={i}
          type="button"
          data-i={i}
          tabIndex={i === stop ? 0 : -1}
          // A press opens the word's sheet, not a toggle: the word studied is the current one.
          aria-current={i === selected ? "true" : undefined}
          data-studied={studied || undefined}
          className={layout === "line" ? "word-inline focus-ring" : "word-tile focus-ring"}
        >
          {layout === "line" ? (
            w.arabic
          ) : (
            <>
              <span lang="ar">{w.arabic}</span>
              {transliteration && w.transliterated ? (
                <span dir="ltr" lang="ar-Latn">
                  {w.transliterated}
                </span>
              ) : null}
              <span dir="ltr">{w.gloss}</span>
            </>
          )}
        </button>
      );
    };

    return layout === "line" ? (
      // A space between words, so the line breaks between them as the verse's Arabic does.
      <p
        lang="ar"
        data-align={alignment === "center" ? "center" : "start"}
        className="word-line text-arabic"
      >
        {words.map((w, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a word's place in its verse is its identity
          <Fragment key={i}>
            {i > 0 ? " " : null}
            {tile(w, i)}
          </Fragment>
        ))}
      </p>
    ) : (
      <div data-align={alignment === "center" ? "center" : "start"} className="word-row">
        {words.map(tile)}
      </div>
    );
  }, [words, layout, alignment, selected, marked, stop, transliteration]);

  return (
    <fieldset
      ref={row}
      dir="rtl"
      onKeyDown={(e) => {
        touch.current = false;
        onKeyDown(e);
      }}
      onPointerDown={(e) => {
        touch.current = e.pointerType !== "mouse";
      }}
      onMouseDown={(e) => {
        // A press in the glance leaves focus on its word: Safari gives a pressed button none, so
        // the word's blur put the card away before the click reached Details.
        if (document.getElementById(glanceId)?.contains(e.target as Node)) e.preventDefault();
      }}
      onClick={onClick}
      onPointerOver={onPointerOver}
      onPointerOut={onPointerOut}
      onFocus={onFocus}
      onBlur={(e) => {
        // Focus moving into the glance (its Details) leaves it open.
        if (document.getElementById(glanceId)?.contains(e.relatedTarget as Node | null)) return;
        hide(true);
      }}
      className={cn("min-w-0", className)}
      {...rest}
    >
      {/* The words wrap in a box of their own: WebKit spreads a flex fieldset's words apart. */}
      {buttons}
      {glance && shown !== null ? (
        <Popover
          anchor={anchor}
          open
          id={glanceId}
          // A tap's glance holds its own way on, so it is a small dialog, not a tooltip.
          role={tapped && onChoose ? "dialog" : "tooltip"}
          // It takes the pointer only while it holds Details; a hover's glance lets it pass.
          interactive={tapped && Boolean(onChoose)}
          className="glance"
        >
          <div dir="ltr">
            {glance(shown)}
            {/* Details, as the app's glance has it: a touch has no hover to glance with and a
                second tap to open, so the way on is a button in the card itself. */}
            {tapped && onChoose ? (
              <div className="flex justify-center px-md pb-sm">
                <Button
                  variant="glass"
                  size="small"
                  onClick={() => {
                    const at = shown;
                    const el = tileAt(at);
                    hide(true);
                    if (el) onChoose(at, el);
                  }}
                >
                  Details
                </Button>
              </div>
            ) : null}
          </div>
        </Popover>
      ) : null}
    </fieldset>
  );
});
