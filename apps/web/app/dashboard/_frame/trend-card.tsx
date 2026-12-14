"use client";

import type { Bar } from "@ws/ui";
import {
  Card,
  cn,
  focusRing,
  HStack,
  Metric,
  Segmented,
  SegmentedItem,
  Text,
  TrendLine,
} from "@ws/ui";
import Link from "next/link";
import { useState } from "react";
import { GLYPH } from "../../../lib/dashboard/glyphs";
import type { Tab } from "../../../lib/dashboard/tools";
import { runningTrend } from "../../../lib/dashboard/trend";

/** A card with a choice between daily activity and its running total. */
export function TrendCard({
  tab,
  value,
  note,
  label,
  bars,
  baseline,
}: {
  tab: Tab;
  value: string;
  note: string;
  label: string;
  bars: Bar[];
  baseline?: number;
}) {
  // Adding daily active installs would count the same phone again every day.
  const dailyOnly = tab.id === "app-activity";
  const [view, setView] = useState<"daily" | "total">(dailyOnly ? "daily" : "total");
  const title =
    view === "daily" ? label : tab.id === "members" ? "Accounts, running total" : "Running total";
  const Glyph = GLYPH[tab.glyph];
  return (
    <Card padding="none" className="relative flex min-w-0 flex-col">
      <Link
        href={tab.href}
        aria-label={`${tab.title}: ${value}, ${note}`}
        className={cn("absolute inset-0 rounded-card", focusRing)}
      />
      <div className="pointer-events-none relative flex min-w-0 flex-1 flex-col gap-md p-md">
        <HStack spacing="sm">
          <Glyph aria-hidden />
          <Text as="span" font="label">
            {tab.title}
          </Text>
        </HStack>
        <Metric value={value} note={note} />
        <div className="pointer-events-auto relative z-raised mt-auto">
          <TrendLine
            label={title}
            bars={view === "daily" ? bars : runningTrend(bars, baseline, tab.id === "members")}
            scale={view === "total" ? "range" : "zero"}
          />
        </div>
      </div>
      {dailyOnly ? null : (
        <div className="relative z-raised px-md pb-md">
          <Segmented aria-label={`${tab.title} chart view`}>
            <SegmentedItem as="button" selected={view === "daily"} onClick={() => setView("daily")}>
              Daily
            </SegmentedItem>
            <SegmentedItem as="button" selected={view === "total"} onClick={() => setView("total")}>
              Total
            </SegmentedItem>
          </Segmented>
        </div>
      )}
    </Card>
  );
}
