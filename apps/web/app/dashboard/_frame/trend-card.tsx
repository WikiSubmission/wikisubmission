"use client";

import type { Bar } from "@ws/ui";
import { Card, cn, focusRing, HStack } from "@ws/ui";
import Link from "next/link";
import { GLYPH } from "../../../lib/dashboard/glyphs";
import type { Tab } from "../../../lib/dashboard/tools";
import { DashboardTrend } from "./dashboard-trend";

/** A card with a choice between daily activity and its running total. */
export function TrendCard({
  tab,
  href,
  value,
  context,
  note,
  label,
  bars,
}: {
  tab: Tab;
  href: string;
  value: string;
  context?: string | undefined;
  note: string;
  label: string;
  bars: Bar[];
}) {
  const Glyph = GLYPH[tab.glyph];
  return (
    <Card className="relative min-w-0">
      <Link
        href={href}
        aria-label={`${tab.title}: ${value}, ${note}`}
        className={cn("absolute inset-0 rounded-card", focusRing)}
      />
      <div className="pointer-events-none relative min-w-0">
        <DashboardTrend
          headline={{
            heading: (
              <HStack as="span" spacing="sm">
                <Glyph aria-hidden />
                {tab.title}
              </HStack>
            ),
            note,
          }}
          bars={bars}
          label={label}
          mode={
            tab.id === "members" ? "accounts" : tab.id === "app-activity" ? "daily" : "activity"
          }
          {...(tab.id === "app-activity"
            ? {
                footnote:
                  "Each install counts once per day, even if someone opens the app several times.",
              }
            : {
                measure:
                  tab.id === "members" ? "accounts" : tab.id === "ai" ? "answers" : "notifications",
                footnote: context,
              })}
        />
      </div>
    </Card>
  );
}
