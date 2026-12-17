"use client";

import type { Bar } from "@ws/ui";
import { Card, cn, focusRing, HStack, Text, VStack } from "@ws/ui";
import Link from "next/link";
import { GLYPH } from "../../../lib/dashboard/glyphs";
import type { Tab } from "../../../lib/dashboard/tools";
import { plural } from "../../../lib/format";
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
      mode={tab.id === "members" ? "accounts" : tab.id === "app-activity" ? "daily" : "activity"}
      renderCard={(chart, days) => {
        const sum = bars.slice(-days).reduce((total, day) => total + day.value, 0);
        const span = days === 1 ? "today" : `in the last ${days} days`;
        const footnote =
          tab.id === "app-activity"
            ? "Each install counts once per day, even if someone opens the app several times."
            : tab.id === "members"
              ? `${plural(sum, "new account", "new accounts")} ${span}.`
              : tab.id === "ai"
                ? `${plural(sum, "answer", "answers")} ${span}.`
                : `${plural(sum, "message", "messages")} sent ${span} across push and email, including test pings.`;
        return (
          <VStack spacing="sm" className="min-w-0">
            <Card padding="none" className="relative flex min-w-0 flex-col">
              <Link
                href={href}
                aria-label={`${tab.title}: ${value}, ${note}`}
                className={cn("absolute inset-0 rounded-card", focusRing)}
              />
              <div className="pointer-events-none relative flex min-w-0 flex-1 flex-col gap-md p-md">
                {chart}
              </div>
            </Card>
            <Text font="caption" color="secondary" className="px-md">
              {footnote} {context}
            </Text>
          </VStack>
        );
      }}
    />
  );
}
