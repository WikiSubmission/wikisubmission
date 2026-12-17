"use client";

import type { Bar } from "@ws/ui";
import { Card, cn, focusRing } from "@ws/ui";
import Link from "next/link";

import { GLYPH } from "../../../lib/dashboard/glyphs";
import type { Tab } from "../../../lib/dashboard/tools";
import { DashboardTrend } from "./dashboard-trend";
import { OverviewFigure } from "./overview-figure";

/** A card with a choice between daily activity and its running total. */
export function TrendCard({
  tab,
  href,
  value,
  note,
  label,
  bars,
}: {
  tab: Tab;
  href: string;
  value: string;
  note: string;
  label: string;
  bars: Bar[];
}) {
  const Glyph = GLYPH[tab.glyph];
  return (
    <Card padding="none" className="relative flex min-w-0 flex-col">
      <Link
        href={href}
        aria-label={`${tab.title}: ${value}, ${note}`}
        className={cn("absolute inset-0 rounded-card", focusRing)}
      />
      <div className="pointer-events-none relative flex min-w-0 flex-1 flex-col gap-md p-md">
        <OverviewFigure icon={<Glyph aria-hidden />} title={tab.title} value={value} note={note} />
        <div className="pointer-events-auto relative z-raised">
          <DashboardTrend
            bars={bars}
            label={label}
            mode={
              tab.id === "members" ? "accounts" : tab.id === "app-activity" ? "daily" : "activity"
            }
          />
        </div>
      </div>
    </Card>
  );
}
