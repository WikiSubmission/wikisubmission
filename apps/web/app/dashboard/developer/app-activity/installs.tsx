"use client";

import { Card, EmptyState, Segmented, SegmentedItem, Text, VStack } from "@ws/ui";
import { useState } from "react";
import {
  APP_ACTIVITY_LABEL,
  APP_VIEWS,
  type AppActivity,
  appActivity,
  PLATFORMS,
} from "../../../../lib/dashboard/app-activity";
import { DashboardTrend } from "../../_frame/dashboard-trend";
import { Periods } from "./periods";

export function Installs({ rows }: { rows: AppActivity }) {
  const [platform, setPlatform] = useState<keyof typeof PLATFORMS>("all");
  const { bars, today, week, month } = appActivity(rows, platform);
  return (
    <VStack spacing="md">
      <Segmented aria-label="App platform" className="self-start">
        {APP_VIEWS.map((key) => (
          <SegmentedItem
            key={key}
            as="button"
            selected={platform === key}
            onClick={() => setPlatform(key)}
          >
            {PLATFORMS[key]}
          </SegmentedItem>
        ))}
      </Segmented>
      {today && week && month ? (
        <>
          <Card>
            <DashboardTrend
              key={platform}
              label={APP_ACTIVITY_LABEL}
              bars={bars}
              summary={
                <>
                  <Periods
                    label="Installs"
                    periods={[today, week, month]}
                    metrics={[
                      ["Active", (r) => r.signed_out + r.signed_in],
                      ["Guest", (r) => r.signed_out],
                      ["Signed in", (r) => r.signed_in],
                      ["Returning", (r) => r.returning_installs],
                    ]}
                  />
                  <Text font="caption">
                    We estimate active installs from the first time each app opens online in the
                    period. Guest means the app was signed out at that first open. Returning means
                    the app also opened in the 30 days before that. Opens while History is paused
                    are excluded. One person can use several devices.
                  </Text>
                </>
              }
            />
          </Card>
          <Text font="caption">
            Today · {today.signed_out} guest · {today.signed_in} signed in ·{" "}
            {today.returning_installs} returning
          </Text>
          {bars.length < 30 ? (
            <Text font="caption">
              Counts start {bars[0]?.label}. Longer periods include only the days shown.
            </Text>
          ) : null}
        </>
      ) : (
        <EmptyState>No opens reported yet. Counts begin when people use an updated app.</EmptyState>
      )}
    </VStack>
  );
}
