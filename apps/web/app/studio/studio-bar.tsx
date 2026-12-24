"use client";

import { site } from "@ws/site";
import { cn, HStack, Segmented, SegmentedItem, Shell, Spacer } from "@ws/ui";
import { usePathname } from "next/navigation";
import { BarTrail } from "../../components/bar-trail";
import { PageSearch } from "../../components/page-search";
import type { SearchSuggestion } from "../../lib/search/types";
import { isShelf, RECENT, recentHref, type Shelf, shelfHref, shelves } from "../../lib/studio";
import { BarSlot } from "./bar-slot";
import { useCardsPast } from "./cards-past";
import { matchStudio, type StudioEntry } from "./match";

export type { StudioEntry };

/**
 * Studio's bar, beneath the navbar on every Studio page, as Music's is: all of it, the newest and each
 * shelf that holds something as one choice, or, on a file or a collection, the way down to it. Its search ends it.
 * On the front the cards offer the same choices, so it waits until they have scrolled past, and
 * takes no room until then.
 */
export function StudioBar({ entries }: { entries: StudioEntry[] }) {
  const path = usePathname();
  const front = path === site.studio;
  const past = useCardsPast();
  const waiting = front && !past;
  const file = entries.find((e) => e.href === path);
  const held = (Object.keys(shelves) as Shelf[]).filter((s) =>
    entries.some((e) => (s === "archives" ? e.archival : e.medium === s)),
  );
  const album = file?.album ? entries.find((e) => e.id === file.album) : undefined;
  const above = file && isShelf(file.shelf) && held.includes(file.shelf) ? file.shelf : null;
  return (
    <div
      inert={waiting}
      className={cn(
        "bar-glass sticky top-hit z-subbar transition-opacity duration-settle ease-settle",
        front && "-mb-hit",
        waiting && "opacity-0",
      )}
    >
      <Shell>
        <HStack as="nav" aria-label="Studio" className="h-hit min-w-0">
          {file ? (
            <BarTrail
              steps={[
                { label: "Studio", href: site.studio },
                ...(above ? [{ label: shelves[above], href: shelfHref(above) }] : []),
                ...(album ? [{ label: album.title, href: album.href }] : []),
                { label: file.title },
              ]}
            />
          ) : (
            <>
              <Segmented aria-label="Studio">
                <SegmentedItem href={site.studio} selected={path === site.studio}>
                  All
                </SegmentedItem>
                {held.length > 1 ? (
                  <SegmentedItem href={recentHref()} selected={path === recentHref()}>
                    {RECENT}
                  </SegmentedItem>
                ) : null}
                {held.map((s) => (
                  <SegmentedItem key={s} href={shelfHref(s)} selected={path === shelfHref(s)}>
                    {shelves[s]}
                  </SegmentedItem>
                ))}
              </Segmented>
              <Spacer />
            </>
          )}
          <BarSlot />
          <PageSearch
            label="Search Studio"
            search={{
              own: {
                placeholder: "Titles, subjects and moods",
                suggest: (query): SearchSuggestion[] => matchStudio(entries, query),
                empty: "Nothing in Studio matches.",
              },
            }}
          />
        </HStack>
      </Shell>
    </div>
  );
}
