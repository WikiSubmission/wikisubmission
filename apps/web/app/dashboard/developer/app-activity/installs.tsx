"use client";

import { Card, EmptyState, Grid, HStack, Segmented, SegmentedItem, Text, VStack } from "@ws/ui";
import { useState } from "react";
import {
  ACTIVITIES,
  APP_VIEWS,
  type AppActions,
  type AppActivity,
  AUDIENCES,
  type Audience,
  actionDays,
  appActivity,
  dailyInstalls,
  PLATFORMS,
} from "../../../../lib/dashboard/app-activity";
import { DashboardTrend } from "../../_frame/dashboard-trend";
import { Periods } from "./periods";

const activityNotes = {
  reading:
    "Each install counts once per UTC day when someone reads, regardless of how much they read.",
  search: "Each install counts once per UTC day, even if someone searches several times.",
  listening: "Each install counts once per UTC day when music or a recitation starts playing.",
};

export function Installs({
  rows,
  actions,
}: {
  rows: AppActivity | null;
  actions: AppActions | null;
}) {
  const [platform, setPlatform] = useState<keyof typeof PLATFORMS>("all");
  const [audience, setAudience] = useState<Audience>("all");
  const { daily, today, week, month } = appActivity(rows ?? [], platform);
  const opens = dailyInstalls(daily, audience);
  const charts = (Object.keys(ACTIVITIES) as Array<keyof typeof ACTIVITIES>).map((kind) => ({
    kind,
    ...dailyInstalls(actionDays(actions ?? [], kind, platform), audience),
  }));
  const reported = charts.filter((chart) => chart.bars.length);
  if (!rows && !actions) return null;
  const platformName = platform === "all" ? "either app" : PLATFORMS[platform];
  const platformPicker = (
    <Segmented aria-label="App platform">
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
  );
  if (!today && !reported.length && rows && actions) {
    return (
      <VStack spacing="md">
        <HStack>{platformPicker}</HStack>
        <EmptyState>No activity reported for {platformName} yet.</EmptyState>
      </VStack>
    );
  }
  return (
    <VStack spacing="md">
      <HStack wrap spacing="sm" className="justify-between">
        {platformPicker}
        <Segmented aria-label="Sign-in status">
          {(Object.keys(AUDIENCES) as Audience[]).map((key) => (
            <SegmentedItem
              key={key}
              as="button"
              selected={audience === key}
              onClick={() => setAudience(key)}
            >
              {AUDIENCES[key]}
            </SegmentedItem>
          ))}
        </Segmented>
      </HStack>
      <Grid cols={2} base={1}>
        {today && week && month ? (
          <Card>
            <DashboardTrend
              label="App opens"
              footnote="Each install counts once per UTC day, at its first online open. One person can use several devices."
              {...opens}
              headline={{ note: opens.bars.at(-1)?.detail ?? "" }}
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
        ) : rows ? (
          <EmptyState>No opens reported for {platformName} yet.</EmptyState>
        ) : null}
        {reported.length ? (
          reported.map(({ kind, bars, rows }) => (
            <Card key={kind}>
              <DashboardTrend
                label={ACTIVITIES[kind]}
                footnote={activityNotes[kind]}
                bars={bars}
                rows={rows}
                headline={{ note: bars.at(-1)?.detail ?? "" }}
              />
            </Card>
          ))
        ) : actions ? (
          <EmptyState>No reading, search or listening reports yet for {platformName}.</EmptyState>
        ) : null}
      </Grid>
      <Text font="caption">
        Sign-in status comes from the first report for each activity that day. Offline activity and
        activity while history is paused are excluded.
      </Text>
    </VStack>
  );
}
