"use client";

import type { LibraryOutlineEntry } from "@ws/db";
import { Button, ChevronGlyph, Option, OptionList, Sheet, Text, UI_COPY, VStack } from "@ws/ui";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { entryHref } from "../../../../lib/library/labels";
import { takeLibraryBar, useLibraryBarSlot } from "../../../../lib/library/place";

/** How far down the viewport the navbar and the Library bar reach, in pixels. */
function barsBelow(): number {
  const root = getComputedStyle(document.documentElement);
  return (
    Number.parseFloat(root.getPropertyValue("--spacing-hit")) * Number.parseFloat(root.fontSize) * 2
  );
}

/**
 * A long work's contents as GitBook's sidebar lists them: a group a chapter with its pages, each
 * a row that opens that page alone. `current`, the page being read, is checked. Onto the work's
 * own page where nothing is open yet, and into the sheet the bar opens from a page.
 */
export function ContentsList({
  slug,
  outline,
  current,
  onChoose,
}: {
  slug: string;
  outline: readonly LibraryOutlineEntry[];
  current?: number | undefined;
  onChoose?: () => void;
}) {
  const chapters: Array<{ head: LibraryOutlineEntry; pages: LibraryOutlineEntry[] }> = [];
  for (const e of outline) {
    if (e.depth === 1 || !chapters.length) chapters.push({ head: e, pages: [] });
    else chapters.at(-1)?.pages.push(e);
  }
  return (
    <VStack as="nav" spacing="md" aria-label={UI_COPY.contents}>
      {chapters.map(({ head, pages }) => (
        <OptionList key={head.position}>
          {[head, ...pages].map((e) => (
            <Option
              key={e.position}
              href={entryHref(slug, e)}
              title={e.title}
              selected={current === e.position}
              opens={current === undefined}
              onClick={onChoose}
            />
          ))}
        </OptionList>
      ))}
    </VStack>
  );
}

/**
 * A page of a long work keeps its place in the Library bar, as the iOS reader's bar holds the
 * sura: once the page's title has scrolled away the bar names it, and a press opens the contents
 * in a sheet, scrolled to the page being read.
 */
export function WorkContents({
  slug,
  outline,
  current,
}: {
  slug: string;
  outline: readonly LibraryOutlineEntry[];
  current: LibraryOutlineEntry;
}) {
  const marker = useRef<HTMLSpanElement>(null);
  const slot = useLibraryBarSlot();
  const [away, setAway] = useState(false);
  const [open, setOpen] = useState(false);

  // Read on every scroll and once as the page settles, so a page opened further down starts with
  // the bar already naming it.
  useEffect(() => {
    const onScroll = () =>
      setAway((marker.current?.getBoundingClientRect().top ?? 0) < barsBelow());
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => takeLibraryBar(away), [away]);

  // The sheet opens on the page being read, not on the book's first chapter.
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() =>
      document.querySelector(".option[aria-current]")?.scrollIntoView({ block: "center" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [open]);

  return (
    <>
      <span ref={marker} aria-hidden />
      {away && slot
        ? createPortal(
            <Button
              variant="glass"
              className="min-w-0 max-w-full"
              aria-haspopup="dialog"
              onClick={() => setOpen(true)}
            >
              <Text as="span" font="label" className="truncate">
                {current.title}
              </Text>
              <ChevronGlyph direction="down" aria-hidden />
            </Button>,
            slot,
          )
        : null}
      <Sheet open={open} onClose={() => setOpen(false)} title={UI_COPY.contents}>
        <ContentsList
          slug={slug}
          outline={outline}
          current={current.position}
          onChoose={() => setOpen(false)}
        />
      </Sheet>
    </>
  );
}
