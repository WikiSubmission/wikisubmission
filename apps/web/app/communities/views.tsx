"use client";

import { isLive, siteGroups } from "@ws/site";
import {
  ChevronGlyph,
  cn,
  focusRing,
  HStack,
  NavLink,
  Segmented,
  SegmentedItem,
  Shell,
  Text,
} from "@ws/ui";
import { usePathname } from "next/navigation";
import { CommunitiesSearchField } from "../../components/communities/communities-search";
import type { CommunityEntry } from "../../lib/communities/search-entries";
import type { TrailStep } from "../../lib/communities/trail";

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
 * area holds many, the vicinity a place shares, and the page itself last, in the first ink. A
 * phone, too narrow for the whole way beside the search, shows the page alone; the pill above
 * the page's title is its way back (`TrailBack`). The communities' search ends the bar on every
 * page (`CommunitiesSearchField`), half the bar at least so its prompt stands whole, and no page
 * beneath keeps a field of its own.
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
            <HStack spacing="xs" className="min-w-0">
              {trail.map((step, i) => {
                const last = i === trail.length - 1;
                return (
                  <HStack
                    key={step.href ?? step.label}
                    spacing="xs"
                    // A phone shows the page alone, beside the search; a desk the whole way.
                    className={cn("min-w-0 shrink", !last && "hidden md:flex")}
                  >
                    {i > 0 ? (
                      <ChevronGlyph color="tertiary" className="hidden md:block" aria-hidden />
                    ) : null}
                    {last ? (
                      <Text as="span" font="label-sm" className="truncate" aria-current="page">
                        {step.label}
                      </Text>
                    ) : step.href ? (
                      <NavLink
                        href={step.href}
                        font="label-sm"
                        color="tertiary"
                        className={cn("truncate rounded-control", focusRing)}
                      >
                        {step.label}
                      </NavLink>
                    ) : (
                      <Text as="span" font="label-sm" color="tertiary" className="truncate">
                        {step.label}
                      </Text>
                    )}
                  </HStack>
                );
              })}
            </HStack>
          ) : (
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
          )}
          <CommunitiesSearchField entries={entries} />
        </HStack>
      </Shell>
    </div>
  );
}
