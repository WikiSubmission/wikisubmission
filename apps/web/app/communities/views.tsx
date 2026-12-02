"use client";

import { isLive, siteGroups } from "@ws/site";
import { Segmented, SegmentedItem } from "@ws/ui";

/**
 * The two views of the communities, as addresses, named as the site map names them: the places
 * people meet, and the groups online.
 */
export const VIEWS = (siteGroups.find((g) => g.id === "community")?.links ?? []).filter(
  (l) => isLive(l) && l.href.startsWith("/communities"),
);

/** The choice between the two as a segmented capsule of glass, the open one its lens. */
export function Views({ selected }: { selected: string }) {
  return (
    <Segmented aria-label="Communities" size="large" className="self-start">
      {VIEWS.map((v) => (
        <SegmentedItem key={v.href} href={v.href} selected={v.href === selected}>
          {v.label}
        </SegmentedItem>
      ))}
    </Segmented>
  );
}
