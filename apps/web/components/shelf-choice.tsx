"use client";

import { Chip, ChipGroup, HStack, MoreLink, VStack } from "@ws/ui";
import type { ComponentProps } from "react";
import { type ReactNode, useState } from "react";

/**
 * A row that chips choose what it holds, as the app's Explore sets the book: the chips, the first
 * chosen, then that row, with the way to all of its kind beneath it where it has one. The home
 * page's book and the Quran front's (the suras, the introduction and the appendices, or the
 * subjects) take it, and the subjects within them their kinds (topics, themes, figures) as small
 * chips (`size`). Every row is drawn on the server, so each link is in the
 * page; the ones not chosen are hidden. A row chosen comes in at its start, its cards rising in
 * one after another (`shelf-arrive`). With a `heading`, the chips stand close under it, and the
 * shown row's own control (`control`: the suras' order) at its trailing end, as the app's Explore
 * heads the book.
 */
export function ShelfChoice({
  label,
  heading,
  shelves,
  size,
}: {
  label: string;
  /** The heading the chips stand under, its trailing end holding the shown row's control. */
  heading?: ReactNode;
  /** The chips' size: small for a choice within another. */
  size?: ComponentProps<typeof Chip>["size"];
  shelves: ReadonlyArray<{
    id: string;
    label: string;
    row: ReactNode;
    /** A control of the row's own at the heading's end, shown while the row is. */
    control?: ReactNode;
    more?: { href: string; label: string } | undefined;
  }>;
}) {
  const [shown, setShown] = useState(shelves[0]?.id);
  // Each choice draws its row anew, so it starts at its first card and its cards rise again.
  const [turn, setTurn] = useState(0);
  const chips = (
    <ChipGroup label={label}>
      {shelves.map((shelf) => (
        <Chip
          key={shelf.id}
          {...(size ? { size } : {})}
          selected={shelf.id === shown}
          onClick={() => {
            if (shelf.id === shown) return;
            setShown(shelf.id);
            setTurn((n) => n + 1);
          }}
        >
          {shelf.label}
        </Chip>
      ))}
    </ChipGroup>
  );
  const control = shelves.find((shelf) => shelf.id === shown)?.control;
  return (
    <VStack spacing="md">
      {heading ? (
        // The chips belong to the heading, so they sit close under it.
        <VStack spacing="sm">
          <HStack spacing="sm" className="justify-between">
            {heading}
            {control ?? null}
          </HStack>
          {chips}
        </VStack>
      ) : (
        chips
      )}
      {shelves.map((shelf) =>
        shelf.id === shown ? (
          <VStack
            key={`${shelf.id}-${turn}`}
            spacing="md"
            {...(turn ? { className: "shelf-arrive" } : {})}
          >
            {shelf.row}
            {shelf.more ? <MoreLink href={shelf.more.href}>{shelf.more.label}</MoreLink> : null}
          </VStack>
        ) : (
          <div key={shelf.id} hidden>
            {shelf.row}
          </div>
        ),
      )}
    </VStack>
  );
}
