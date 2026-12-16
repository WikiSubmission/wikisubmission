"use client";

import { Chip, ChipGroup, HStack, MoreLink, VStack } from "@ws/ui";
import type { ComponentProps } from "react";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

/**
 * A row that chips choose what it holds, as the app's Explore sets the book: the chips, the first
 * chosen, then that row, with the way to all of its kind beneath it where it has one. The home
 * page's book and the Quran front's (the suras, the introduction and the appendices, or the
 * subjects) take it, and the subjects within them their kinds (topics, themes, figures) as small
 * chips (`size`). Every row is drawn on the server, so each link is in the
 * page; the ones not chosen are hidden. A row chosen comes in at its start, its cards rising in
 * one after another (`shelf-arrive`). The shown row's own control (`control`: the suras' order)
 * stands at the chips' trailing end, as the app's Explore sets it.
 */
export function ShelfChoice({
  label,
  shelves,
  size,
}: {
  label: string;
  /** The chips' size: small for a choice within another. */
  size?: ComponentProps<typeof Chip>["size"];
  shelves: ReadonlyArray<{
    id: string;
    label: string;
    /** A glyph before the chip's label. */
    icon?: ReactNode;
    row: ReactNode;
    /** A control of the row's own at the chips' end, shown while the row is. */
    control?: ReactNode;
    more?: { href: string; label: string } | undefined;
  }>;
}) {
  const [shown, setShown] = useState(shelves[0]?.id);
  // The row the page opens on does not rise; every one chosen after it does.
  const [chosen, setChosen] = useState(false);
  const rows = useRef<HTMLDivElement>(null);
  // A row chosen starts at its first card, wherever it was left.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a choice is what sends the rows back
  useLayoutEffect(() => {
    for (const row of rows.current?.querySelectorAll(".shelf-row") ?? []) row.scrollLeft = 0;
  }, [shown]);
  const chips = (
    // Raised over the row beneath, whose room for a card's ring and lift reaches up over the
    // chips' foot and took their presses there; the row itself must take touches, or Safari
    // will not scroll it.
    // One line, as the app's chips stand: where they outgrow the width they scroll, fading at
    // the edge more lies past, before the row's control.
    <ChipGroup label={label} scroll className="relative z-raised flex-1">
      {shelves.map((shelf) => (
        <Chip
          key={shelf.id}
          {...(size ? { size } : {})}
          selected={shelf.id === shown}
          icon={shelf.icon}
          onClick={() => {
            if (shelf.id === shown) return;
            setShown(shelf.id);
            setChosen(true);
          }}
        >
          {shelf.label}
        </Chip>
      ))}
    </ChipGroup>
  );
  const control = shelves.find((shelf) => shelf.id === shown)?.control;
  return (
    <VStack spacing="sm">
      {/* One row whether or not the choice has a control: a wrapper that came and went drew every
          chip anew, its glass with it, at each choice. */}
      <HStack spacing="sm" className="justify-between">
        {chips}
        {control}
      </HStack>
      {/* Every row stays built and only the chosen one shows: building the suras anew at each choice
          held the page still for over a second. An entrance runs again whenever its row shows. */}
      <div ref={rows} className="contents">
        {shelves.map((shelf) => (
          <VStack
            key={shelf.id}
            spacing="md"
            hidden={shelf.id !== shown}
            {...(chosen ? { className: "shelf-arrive" } : {})}
          >
            {shelf.row}
            {shelf.more ? <MoreLink href={shelf.more.href}>{shelf.more.label}</MoreLink> : null}
          </VStack>
        ))}
      </div>
    </VStack>
  );
}
