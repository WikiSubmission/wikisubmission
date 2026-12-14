"use client";

import { PageSheetRow } from "@ws/reader";
import { Segmented, SegmentedItem } from "@ws/ui";
import type { ReactNode } from "react";

/** A part of a topic's page, as its tab names it. */
export interface TopicTab {
  id: string;
  label: string;
  /** Its glyph before its name. */
  icon: ReactNode;
  /** How much it holds, beside its name; none for the overview. */
  count?: number | undefined;
  href: string;
}

/**
 * A topic's parts as one segmented control at the leading end of the sheet's second row, as a
 * sura's modes stand on a phone: Overview, Library and Works, each only where it holds something,
 * each with its glyph and how much it holds ("Library 332"), the count a step quieter. Each is a link, so a part is an address and
 * Back returns to the last.
 */
export function TopicTabs({ tabs, selected }: { tabs: TopicTab[]; selected: string }) {
  if (tabs.length < 2) return null;
  return (
    <PageSheetRow aria-label="Parts of the topic">
      <Segmented aria-label="Parts of the topic">
        {tabs.map((t) => (
          <SegmentedItem
            key={t.id}
            href={t.href}
            scroll={false}
            selected={t.id === selected}
            icon={t.icon}
            count={t.count}
          >
            {t.label}
          </SegmentedItem>
        ))}
      </Segmented>
    </PageSheetRow>
  );
}
