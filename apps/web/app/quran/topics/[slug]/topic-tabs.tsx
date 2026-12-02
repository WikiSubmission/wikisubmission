"use client";

import { PageSheetRow } from "@ws/reader";
import { Segmented, SegmentedItem } from "@ws/ui";

/** A part of a topic's page, as its tab names it. */
export interface TopicTab {
  id: string;
  label: string;
  /** How much it holds, beside its name; none for the overview. */
  count?: number | undefined;
  href: string;
}

/**
 * A topic's parts as one segmented control in the sheet's second row, as a sura's modes stand:
 * Overview, Verses, Library and Works, each only where it holds something and each with how much
 * ("Library 332"). Each is a link, so a part is an address and Back returns to the last.
 */
export function TopicTabs({ tabs, selected }: { tabs: TopicTab[]; selected: string }) {
  if (tabs.length < 2) return null;
  return (
    <PageSheetRow
      aria-label="Parts of the topic"
      className="flex min-h-hit items-center justify-center gap-xs"
    >
      <Segmented aria-label="Parts of the topic">
        {tabs.map((t) => (
          <SegmentedItem key={t.id} href={t.href} scroll={false} selected={t.id === selected}>
            {t.label}
            {t.count === undefined ? null : (
              <span className="ms-xs tabular-nums opacity-60">{t.count}</span>
            )}
          </SegmentedItem>
        ))}
      </Segmented>
    </PageSheetRow>
  );
}
