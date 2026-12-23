"use client";

import { Button, CloseGlyph, SheetButton, Text } from "@ws/ui";
import { cover } from "@ws/ui/covers";
import { useEffect, useRef } from "react";
import { CoverImage } from "../../../../components/cover-image";
import { StudyContent } from "../../../../components/day-study";
import { DAILY } from "../../../../content/daily";
import { type QuranDay, readOnOf, type Study } from "../../../../lib/daily";
import { ReadOnRow } from "./read-on";
import { Failed, Waiting } from "./states";
// Its own styles, for the Quran front, which raises it without the rest of the page.
import "./daily.css";

/**
 * The day's study, as a sheet rising over the page: its title and place at the head with the way
 * out; then the study as a short read, the paragraph placing the passage first, its paragraphs
 * with the verses it leans on as the reader's own verse cards; then Read on, the day's own passage
 * and the readings the study sends a reader on to, each opening the reader, where the whole
 * passage is read. Done at its foot. A study that did not load says so, with Try again.
 */
export function StudySheet({
  open,
  day,
  study,
  place,
  names,
  onRetry,
  onClose,
}: {
  open: boolean;
  day: QuranDay;
  /** The day's study; undefined while it is read, `failed` when the read did not come back. */
  study: Study | null | undefined | "failed";
  place: string | null;
  /** The suras' names, by number less one, for Read on's cards. */
  names: readonly string[];
  /** Reads the study again after a failed read. */
  onRetry: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  // Whether the press began on the scrim.
  const outside = useRef(false);
  const leave = useRef(onClose);
  leave.current = onClose;
  const picture = day.cover ? cover("sura", day.cover) : undefined;

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      sheet.current?.focus({ preventScroll: true });
    }
    if (!open && d.open) d.close();
  }, [open]);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes it from the keyboard (onCancel)
    <dialog
      ref={dialog}
      className="study"
      aria-labelledby="study-title"
      onCancel={(e) => {
        e.preventDefault();
        leave.current();
      }}
      onClose={() => {
        if (open) leave.current();
      }}
      // A press on the scrim around the sheet closes it; Escape does from the keyboard (onCancel).
      // A verse followed closes it too, so the sheet the reader raises for it is not beneath it; one
      // opened in a new tab leaves the read where it was.
      onPointerDown={(e) => {
        outside.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (
          // A press begun in the read and let go outside it, as words are selected, is not one on the scrim.
          (e.target === e.currentTarget && outside.current) ||
          (e.target as Element).closest('a[href]:not([target="_blank"])')
        )
          leave.current();
      }}
    >
      <div ref={sheet} className="study-sheet" tabIndex={-1}>
        <div className="study-head">
          <div>
            <Text as="h2" id="study-title" font="label" weight="semibold" color="primary">
              {day.title}
            </Text>
            {place ? <Text font="caption">{DAILY.studyOf(place)}</Text> : null}
          </div>
          <SheetButton aria-label={DAILY.close} onClick={() => leave.current()}>
            <CloseGlyph />
          </SheetButton>
        </div>
        <div className="study-body">
          {/* The day's painting leads the read, as it leads the day's card and its deck, so the
              study stands as the day's own and not a page of prose. */}
          {picture ? (
            <span className="study-art" aria-hidden>
              <CoverImage
                src={picture}
                sizes="(min-width: 640px) 36rem, 100vw" // tokens-allow: a responsive image hint for the browser, not a visual value
              />
            </span>
          ) : null}
          {study === "failed" ? (
            <Failed retry={onRetry} />
          ) : study === undefined ? (
            <Waiting />
          ) : study === null ? (
            <Text font="body">{DAILY.noStudy}</Text>
          ) : (
            <StudyContent study={study} />
          )}
          {study === undefined || study === "failed" ? null : (
            <ReadOnRow cards={readOnOf(day, study)} names={names} />
          )}
        </div>
        <div className="study-foot">
          <Button size="large" onClick={() => leave.current()}>
            {DAILY.done}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
