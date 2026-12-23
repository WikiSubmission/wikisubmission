"use client";

import { designTokens } from "@ws/tokens";
import type { ButtonHTMLAttributes, ReactNode, TouchEvent } from "react";
import { useEffect, useId, useRef, useState } from "react";
import { cn, focusRing } from "./cn.ts";
import { UI_COPY } from "./copy.ts";
import { ChevronGlyph, CloseGlyph } from "./icons.tsx";

export interface SheetProps {
  /** The one truth of whether it shows. Escape, the scrim, a pull and the dismiss only ask. */
  open: boolean;
  /** Asked to close. Leave `open` true to refuse, as a sheet mid-save does. */
  onClose: () => void;
  title: ReactNode;
  /** One body line under the heading saying what the sheet affects. */
  note?: ReactNode;
  /** What chooses among the sheet's views, under the heading, in place while the content scrolls. */
  bar?: ReactNode;
  /** Which of those views is shown: another begins at its top, wherever the last was left. */
  view?: string | undefined;
  children: ReactNode;
  footer?: ReactNode;
  /**
   * "close" ends a flow with an x. "lower" drops content back down with a chevron. "none" draws no
   * button: the card's own Cancel, Escape and the scrim are the ways out (FieldDialog).
   */
  dismiss?: "close" | "lower" | "none";
  /**
   * "content" scrolls everything between the heading and the actions. "child" hands the height
   * to the child instead, for a child with its own pinned header and scrolling list.
   */
  scroll?: "content" | "child";
  /**
   * Where the sheet sits on a phone. "bottom" rises from the bottom edge, for a choice among a
   * few things. "top" hangs from the top edge and grows downward, for a field: its content
   * changes as you type, the keyboard takes the bottom half, and the field must not move.
   * "center" is a small card in the middle of the screen, for one field or one question
   * (FieldDialog); it never grows past the status width, and once open it keeps its top edge
   * and grows downward, so suggestions arriving beneath a field move nothing above them.
   */
  anchor?: "bottom" | "top" | "center";
  /**
   * Buttons in the sheet's toolbar, before its dismiss: `SheetButton`s, for what acts on the whole
   * sheet (stopping the music) rather than on a part of its content.
   */
  actions?: ReactNode;
  /**
   * Stand as tall as the sheet may, whatever it holds, for content that sizes itself to the room
   * (a player's artwork, `MediaStage`); with `scroll="child"`.
   */
  fill?: boolean;
}

/** The round buttons of a sheet's toolbar: its dismiss, and any action beside it. */
const HEAD_BUTTON = cn(
  "press flex size-hit-sm shrink-0 items-center justify-center rounded-pill bg-fill text-ink-2",
  focusRing,
);

/** A button in a sheet's toolbar (`actions`), drawn as its dismiss is: a glyph on the fill. */
export function SheetButton({
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { "aria-label": string }) {
  return (
    <button
      type="button"
      title={rest["aria-label"]}
      className={cn(HEAD_BUTTON, className)}
      {...rest}
    />
  );
}

/** A pull past this share of the sheet's height, or a flick faster than this, lowers it. */
const { share: DISMISS_SHARE, speed: DISMISS_SPEED } = designTokens.motion.pull;

/**
 * The one sheet, as the system presents one: on a phone and a desk alike it rises from the bottom
 * edge and rests on it, its top corners round, the home indicator's room kept beneath, centered 520
 * wide above the narrow breakpoint (a field's sheet, `top`, hangs from the top instead, since the
 * keyboard takes the bottom; a small edit, `center`, is a card in the middle of the screen). Glass over the scrim. The heading sits in a band of its own at the
 * top, one row as high as its dismiss, a 32 fill circle at the trailing edge, with the title in
 * the interface label face centered on it and the note beneath in the second ink; the band is as
 * short as the reader's page sheet's, since a title and an x need no more. The content scrolls under the band, which takes a hairline once
 * anything has scrolled beneath it, so nothing ever runs into the title. A pull down from the band
 * lowers it on touch. No drag indicator. On opening, the sheet itself takes focus, so no control
 * is ringed before anyone has touched one. Choices inside are an OptionList.
 */
export function Sheet({
  open,
  onClose,
  title,
  note,
  bar,
  view,
  children,
  footer,
  dismiss = "close",
  scroll = "content",
  anchor = "bottom",
  fill = false,
  actions,
}: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const noteId = useId();
  const [scrolled, setScrolled] = useState(false);
  const [drag, setDrag] = useState(0);
  const close = useRef(onClose);
  close.current = onClose;
  const shown = useRef(open);
  shown.current = open;
  // A centered card's top edge, held where it opened (null: centered as it is drawn).
  const [top, setTop] = useState<number | null>(null);
  // Bumped when the browser closes the dialog on its own while `open` holds, so it shows again.
  const [refused, setRefused] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `refused` re-runs the effect to show a sheet the browser closed against `open`
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      setScrolled(false);
      // The field marked for focus takes it here, in the same task as the tap or key that opened
      // the sheet. A phone raises its keyboard only for a focus that happens inside that task, so
      // this cannot wait for a frame. Without one, the sheet itself takes focus, not its first
      // button, which would wear a focus ring no one asked for.
      const field = el.querySelector<HTMLElement>("[data-autofocus]");
      if (field) {
        field.focus({ preventScroll: true });
        // The caret goes to the end of what is there. An email or a number field has no
        // selection to set and throws when asked, so only the kinds that have one are asked.
        if (
          field instanceof HTMLInputElement &&
          /^(text|search|url|tel|password)$/.test(field.type)
        )
          field.setSelectionRange(field.value.length, field.value.length);
      } else surface.current?.focus({ preventScroll: true });
    }
    if (!open && el.open) {
      el.close();
      setTop(null);
    }
  }, [open, refused]);

  // A centered card that opens in the middle keeps its top edge there while its content changes,
  // growing downward as suggestions arrive, so the buttons beneath never move under the pointer.
  // A new window size centers it again.
  useEffect(() => {
    if (anchor !== "center" || !open) return;
    const again = () => setTop(null);
    window.addEventListener("resize", again);
    return () => window.removeEventListener("resize", again);
  }, [anchor, open]);
  useEffect(() => {
    if (anchor === "center" && open && top === null && ref.current?.open)
      setTop(ref.current.getBoundingClientRect().top);
  }, [anchor, open, top]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: another view is what sends it to the top
  useEffect(() => {
    body.current?.scrollTo(0, 0);
  }, [view]);

  // A pull down from the heading's band lowers a bottom sheet on touch, as the system's does.
  // The pull is measured from the ref, not the rendered `drag`: a fast flick can end before its
  // last move has rendered, and the ref holds where the finger really was.
  const pull = useRef({ y: 0, t: 0, last: 0, on: false });
  // Whether the press began on the scrim. One begun inside and let go outside, as words are selected
  // or as a field closes and the sheet moves from under the pointer, is also a click on the dialog.
  const outside = useRef(false);
  const onTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (anchor !== "bottom" || !t || e.touches.length !== 1) return;
    pull.current = { y: t.clientY, t: e.timeStamp, last: t.clientY, on: true };
  };
  const onTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!pull.current.on || !t) return;
    pull.current.last = t.clientY;
    setDrag(Math.max(0, t.clientY - pull.current.y));
  };
  const onTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    if (!pull.current.on) return;
    pull.current.on = false;
    const pulled = Math.max(0, pull.current.last - pull.current.y);
    const height = surface.current?.clientHeight ?? 1;
    const speed = pulled / Math.max(1, e.timeStamp - pull.current.t);
    setDrag(0);
    if (pulled > height * DISMISS_SHARE || speed > DISMISS_SPEED) close.current();
  };

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape reaches the dialog as its cancel event; the click only covers the scrim
    <dialog
      ref={ref}
      aria-labelledby={headingId}
      aria-describedby={note ? noteId : undefined}
      // Escape asks, as every other way out does; the browser does not close the sheet itself.
      onCancel={(e) => {
        e.preventDefault();
        close.current();
      }}
      // A close the effect made after `open` went false is already known. One the browser made on
      // its own (a second Escape it will not let a page refuse) is asked, and undone if refused.
      // The event can come well after the close, when the sheet is already up again: an open
      // dialog means it speaks of the time before.
      onClose={() => {
        if (!shown.current || ref.current?.open) return;
        close.current();
        setRefused((n) => n + 1);
      }}
      onPointerDown={(e) => {
        outside.current = e.target === ref.current;
      }}
      onClick={(e) => {
        if (e.target === ref.current && outside.current) close.current();
      }}
      data-anchor={anchor}
      style={top === null ? undefined : { top, bottom: "auto", marginBlock: 0 }}
      className={cn(
        // Its own alignment, whatever holds it: a dialog opened from a centered cutout reads from the start.
        "sheet m-0 bg-transparent p-0 text-start",
        anchor === "top"
          ? "fixed inset-x-sm top-sm bottom-auto w-auto max-w-none md:inset-x-0 md:mx-auto md:mt-section-lg md:w-full md:max-w-sheet"
          : anchor === "center"
            ? "fixed inset-x-sm inset-y-0 my-auto h-fit w-auto max-w-none md:inset-x-0 md:mx-auto md:w-full md:max-w-status"
            : "fixed inset-x-0 top-auto bottom-0 w-full max-w-none md:mx-auto md:max-w-sheet",
      )}
    >
      <div
        ref={surface}
        tabIndex={-1}
        className={cn(
          "sheet-surface glass flex flex-col outline-none",
          // Its height is its limit, which the surface's max-height sets.
          fill && "h-dvh",
          anchor === "bottom" ? "rounded-t-sheet" : "rounded-sheet",
        )}
        style={
          drag
            ? { transform: `translateY(${drag}px)`, transition: "none" }
            : top !== null
              ? { maxHeight: `calc(100dvh - ${top}px - var(--spacing-sm))` }
              : undefined
        }
      >
        <div
          className={cn(
            "sheet-head flex shrink-0 flex-col gap-sm px-sheet-margin pt-md",
            anchor === "center" ? "pb-xs" : "pb-sm",
          )}
          data-scrolled={scrolled}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          onTouchCancel={onTouchEnd}
        >
          <div className="flex items-center justify-between gap-sm">
            <div className="flex min-w-0 flex-col gap-xs">
              <h2 id={headingId} className="text-label text-ink-1">
                {title}
              </h2>
              {note ? (
                <p id={noteId} className="text-subhead text-pretty text-ink-2">
                  {note}
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-xs">
              {actions}
              {dismiss !== "none" ? (
                <button
                  type="button"
                  onClick={() => close.current()}
                  aria-label={dismiss === "close" ? UI_COPY.close : UI_COPY.lower}
                  className={HEAD_BUTTON}
                >
                  {dismiss === "close" ? <CloseGlyph /> : <ChevronGlyph direction="down" />}
                </button>
              ) : null}
            </div>
          </div>
          {bar}
        </div>
        <div
          ref={body}
          onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 0)}
          className={cn(
            "sheet-body min-h-0 flex-1 px-sheet-margin pb-sheet-margin",
            scroll === "child" ? "flex flex-col overflow-hidden" : "overflow-y-auto",
          )}
        >
          {children}
        </div>
        {footer ? (
          <div className="flex shrink-0 flex-wrap justify-end gap-sm border-t border-hairline-1 px-sheet-margin py-md">
            {footer}
          </div>
        ) : null}
      </div>
    </dialog>
  );
}
