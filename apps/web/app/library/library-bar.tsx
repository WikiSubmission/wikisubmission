"use client";

import { HStack, Segmented, SegmentedItem, Shell, Spacer } from "@ws/ui";
import { usePathname } from "next/navigation";
import { BookmarksBarButton } from "../../components/bookmarks/bookmark-toggle";
import { PageSearch } from "../../components/page-search";
import { setLibraryBarSlot, useLibraryBarTaken, useLibrarySection } from "../../lib/library/place";
import { EVERYTHING, type ScopeId } from "../../lib/search/scopes";

/**
 * The Library's bar, beneath the navbar on every Library page: the whole Library and each section
 * as one segmented choice, so moving between them is a press, never a trip back through pages.
 * Its search opens the site's on the section in view (`PageSearch`). Bookmarks, which keep works too, sits at its end,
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
  const section = sections.find((s) => s.slug === current);
  const title = section?.title;
  const scope: ScopeId = section?.slug ?? EVERYTHING;
  const taken = useLibraryBarTaken();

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
          <PageSearch
            label={scope === EVERYTHING ? "Search the Library" : `Search ${title}`}
            search={{ scope }}
          />
          <BookmarksBarButton />
        </HStack>
      </Shell>
    </div>
  );
}
