"use client";

import { isLive, siteGroups } from "@ws/site";
import { HStack, Segmented, SegmentedItem, Shell, Spacer } from "@ws/ui";
import { usePathname } from "next/navigation";
import { BarTrail, type TrailStep } from "../../components/bar-trail";
import { CommunitiesSearch } from "../../components/communities/communities-search";
import type { CommunityEntry } from "../../lib/communities/search-entries";

/**
 * The two views of the communities, as addresses, named as the site map names them: the places
 * people meet, and the groups online.
 */
export const VIEWS = (siteGroups.find((g) => g.id === "community")?.links ?? []).filter(
  (l) => isLive(l) && l.href.startsWith("/communities"),
);

/**
 * The Communities bar, beneath the navbar on every Communities page, as the Library's bar stands
 * over its pages. On the two views it is the choice between them, one segmented capsule; on a
 * page beneath them (an area, a vicinity, a place) it is the way down to it, each step back a
 * link, as a site-map group's bar shows its trail: Communities, the area, the country where the
 * area holds many, the vicinity a place shares, and the page itself last, in the first ink. The
 * trail has the bar's room (`BarTrail`), and the communities' search ends the bar on every page as
 * a button (`CommunitiesSearch`).
 */
export function CommunitiesBar({
  trails,
  entries,
}: {
  trails: Record<string, TrailStep[]>;
  entries: CommunityEntry[];
}) {
  const path = usePathname();
  const trail = trails[path];
  const selected = VIEWS.find((v) => v.href !== "/communities" && path.startsWith(v.href))?.href;
  return (
    <div className="bar-glass sticky top-hit z-subbar">
      <Shell>
        <HStack as="nav" aria-label="Communities" className="h-hit min-w-0">
          {trail ? (
            <BarTrail steps={trail} />
          ) : (
            <>
              <Segmented aria-label="Communities">
                {VIEWS.map((v) => (
                  <SegmentedItem
                    key={v.href}
                    href={v.href}
                    selected={v.href === (selected ?? "/communities")}
                  >
                    {v.label}
                  </SegmentedItem>
                ))}
              </Segmented>
              <Spacer />
            </>
          )}
          <CommunitiesSearch entries={entries} />
        </HStack>
      </Shell>
    </div>
  );
}
