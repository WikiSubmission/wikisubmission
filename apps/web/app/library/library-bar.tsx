"use client";

import { HStack, Segmented, SegmentedItem, Shell, Spacer } from "@ws/ui";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { BookmarksBarButton } from "../../components/bookmarks/bookmark-toggle";
import { setLibraryBarSlot, useLibraryBarTaken, useLibrarySection } from "../../lib/library/place";
import { restSearch } from "../../lib/search/open";
import { EVERYTHING, type ScopeId } from "../../lib/search/scopes";

/**
 * The Library's bar, beneath the navbar on every Library page: the whole Library and each section
 * as one segmented choice, so moving between them is a press, never a trip back through pages.
 * While it is up the site's dock waits at the foot as the Library's search, for the section in
 * view: the search lives there, not on the page. Bookmarks, which keep works too, sits at its end,
 * outside the segments, so it stays in reach while a phone scrolls them. Once a work's title has
 * scrolled away, the work's place in its text takes the segments' room (`WorkContents`).
 */
export function LibraryBar({
  sections,
}: {
  sections: ReadonlyArray<{ slug: string; title: string }>;
}) {
  const path = usePathname();
  const workSection = useLibrarySection();
  const parts = path.split("/").filter(Boolean);
  const onWork = parts[1] === "work";
  const current = onWork ? workSection : (parts[1] ?? null);
  // A section is a scope: the search beneath the bar looks in the section in view.
  const scope: ScopeId = sections.find((s) => s.slug === current)?.slug ?? EVERYTHING;
  const taken = useLibraryBarTaken();
  useEffect(() => restSearch({ query: "", scope }), [scope]);

  return (
    <div className="bar-glass sticky top-hit z-subbar">
      <Shell>
        <HStack as="nav" aria-label="Library" className="h-hit">
          <div ref={setLibraryBarSlot} className="flex min-w-0 flex-1" hidden={!taken} />
          <Segmented aria-label="Library sections" hidden={taken}>
            <SegmentedItem href="/library" selected={!onWork && current === null}>
              All
            </SegmentedItem>
            {sections.map((s) => (
              <SegmentedItem key={s.slug} href={`/library/${s.slug}`} selected={current === s.slug}>
                {s.title}
              </SegmentedItem>
            ))}
          </Segmented>
          {taken ? null : <Spacer />}
          <BookmarksBarButton />
        </HStack>
      </Shell>
    </div>
  );
}
