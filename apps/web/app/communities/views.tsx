"use client";

import { isLive, siteGroups } from "@ws/site";
import { HStack, Segmented, SegmentedItem, Shell } from "@ws/ui";
import { usePathname } from "next/navigation";

/**
 * The two views of the communities, as addresses, named as the site map names them: the places
 * people meet, and the groups online.
 */
export const VIEWS = (siteGroups.find((g) => g.id === "community")?.links ?? []).filter(
  (l) => isLive(l) && l.href.startsWith("/communities"),
);

/**
 * The Communities bar, beneath the navbar on every Communities page, as the Library's bar stands
 * over its pages: the two views as one segmented choice, so the other is a press away wherever a
 * reader has browsed to. A place, a vicinity and an area are the places people meet, so that view
 * stays chosen over them.
 */
export function CommunitiesBar() {
  const path = usePathname();
  const selected = VIEWS.find((v) => v.href !== "/communities" && path.startsWith(v.href))?.href;
  return (
    <div className="bar-glass sticky top-hit z-subbar">
      <Shell>
        <HStack as="nav" aria-label="Communities" className="h-hit">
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
        </HStack>
      </Shell>
    </div>
  );
}
