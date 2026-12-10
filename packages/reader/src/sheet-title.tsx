"use client";

import { ChevronGlyph, cn, focusRing, Menu, Text } from "@ws/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { DockProgress } from "./dock.tsx";
import { PageSheetTitle } from "./page-sheet.tsx";

/**
 * The page's name in its sheet's bar as the way to its neighbors, as the app's reader titles a
 * sura: the place ("Sura 2", "Appendix 8") with a chevron, and beneath it a ring of how far
 * through the page the reader is after the name and the place reached ("The Heifer · 40/286").
 * A press opens the whole run in a menu hung beneath it, opened on the page's own row
 * (`aria-current`), and a choice closes it. It takes the place of the steps above the dock.
 */
export function SheetTitlePicker({
  title,
  caption,
  progress,
  progressLabel,
  label,
  menuLabel,
  children,
}: {
  /** The place: "Sura 2". */
  title: string;
  /** The name and the place reached: "The Heifer · 40/286"; empty for none, the ring then by the name. */
  caption: string;
  /** How far through, 0 to 1. */
  progress: number;
  /** The ring's name: "Verse 40 of 286". */
  progressLabel: string;
  /** The button's name: "Sura 2, The Heifer, verse 40 of 286. Choose a sura". */
  label: string;
  /** The menu's name: "Suras". */
  menuLabel: string;
  /** The run to choose from, given the way to close the menu once a choice is made. */
  children: (close: () => void) => ReactNode;
}) {
  const anchor = useRef<HTMLSpanElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  // Opened on the open page's row in the whole run, centered, rather than at the top of the list
  // or on its row under Recent.
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() =>
      [...(list.current?.querySelectorAll("[aria-current=page], [aria-selected=true]") ?? [])]
        .find((row) => !row.closest("[data-recent]"))
        ?.scrollIntoView({ block: "center" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [open]);
  const close = () => setOpen(false);
  // With no line beneath the name (the introduction, named by its place alone), the ring follows
  // the name, rather than standing alone on an empty line set in by the line's gap.
  const ring = (
    <DockProgress progress={progress} label={progressLabel} className="sheet-title-ring" />
  );
  return (
    <PageSheetTitle>
      <span ref={anchor} className="flex min-w-0">
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={label}
          onClick={() => setOpen((o) => !o)}
          // Stretched, not start-aligned: a row of unbreakable text asks for its whole width as its
          // minimum, so only a row held to the button's width can truncate.
          className={cn("flex min-w-0 flex-col items-stretch rounded-row text-start", focusRing)}
        >
          <span className="flex min-w-0 items-center gap-xs">
            <Text as="span" font="label" color="primary" className="truncate">
              {title}
            </Text>
            {caption ? null : ring}
            <ChevronGlyph direction="down" color="tertiary" aria-hidden />
          </span>
          {caption ? (
            <Text
              as="span"
              font="caption"
              color="tertiary"
              className="flex min-w-0 items-center gap-xs tabular-nums"
            >
              <span className="truncate">{caption}</span>
              {ring}
            </Text>
          ) : null}
        </button>
      </span>
      <Menu anchor={anchor} open={open} onClose={close} wide aria-label={menuLabel}>
        <div ref={list} className="p-sm">
          {children(close)}
        </div>
      </Menu>
    </PageSheetTitle>
  );
}
