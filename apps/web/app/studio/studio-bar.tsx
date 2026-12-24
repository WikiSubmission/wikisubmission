"use client";

import { site } from "@ws/site";
import { cn, HStack, Segmented, SegmentedItem, Shell, Spacer } from "@ws/ui";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BarTrail } from "../../components/bar-trail";
import { PageSearch } from "../../components/page-search";
import type { SearchSuggestion } from "../../lib/search/types";
import {
  isShelf,
  OPENING_ID,
  RECENT,
  recentHref,
  type Shelf,
  shelfHref,
  shelves,
} from "../../lib/studio";
import { matchStudio, type StudioEntry } from "./match";

export type { StudioEntry };

/**
 * Studio's bar, beneath the navbar on every Studio page, as Music's is: all of it, the newest and each
 * shelf that holds something as one choice, or, on a file or an album, the way down to it. Its search ends it.
 * On the front it waits until the opening has scrolled past, and takes no room until then.
 */
export function StudioBar({ entries }: { entries: StudioEntry[] }) {
  const path = usePathname();
  const front = path === site.studio;
  const [past, setPast] = useState(false);
  useEffect(() => {
    const opening = front ? document.getElementById(OPENING_ID) : null;
    if (!opening) return;
    const seen = new IntersectionObserver(([entry]) => setPast(!entry?.isIntersecting));
    seen.observe(opening);
    return () => {
      seen.disconnect();
      setPast(false);
    };
  }, [front]);
  const waiting = front && !past;
  const file = entries.find((e) => e.href === path);
  const held = (Object.keys(shelves) as Shelf[]).filter((s) =>
    entries.some((e) => (s === "archives" ? e.archival : e.medium === s)),
  );
  const album = file?.album ? entries.find((e) => e.id === file.album) : undefined;
  const above = file && isShelf(file.medium) ? file.medium : null;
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
