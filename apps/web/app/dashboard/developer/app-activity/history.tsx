"use client";

import type { Returns } from "@ws/db";
import { Card, Grid, Metric, Select, Text, VStack } from "@ws/ui";
import { useState } from "react";
import { count } from "../../../../lib/format";
import { ChartHeader } from "../../_frame/chart-header";
import { Periods } from "./periods";

export function History({ periods }: { periods: Returns<"app_history_activity"> }) {
  const [days, setDays] = useState(7);
  const row = periods.find((r) => r.days === days) ?? periods[0];
  if (!row) return null;
  return (
    <Card>
      <VStack spacing="md">
        <ChartHeader
          title="Signed-in activity"
          table={
            <>
              <Periods
                label="Account history"
                periods={periods}
                metrics={[
                  ["Active accounts", (r) => r.active],
                  ["Active on multiple days", (r) => (r.days === 1 ? null : r.repeat_accounts)],
                  ["Readers", (r) => r.readers],
                  ["iOS readers", (r) => r.ios_readers],
                  ["Android readers", (r) => r.android_readers],
                  ["Reading visits", (r) => r.visits],
                  ["Visits with audio", (r) => r.listens],
                  ["Searches", (r) => r.searches],
                ]}
              />
              <Text font="caption">
                An active account has a saved reading visit or search. A reader who uses both apps
                counts once overall. Paused or deleted history leaves gaps.
              </Text>
            </>
          }
        >
          <Select
            aria-label="Account activity time range"
            value={row.days}
            onChange={(e) => setDays(Number(e.currentTarget.value))}
          >
            {periods.map((r) => (
              <option key={r.days} value={r.days}>
                {r.days === 1 ? "Today" : r.days + "d"}
              </option>
            ))}
          </Select>
        </ChartHeader>
        <Grid cols={4} base={2}>
          <Metric value={count(row.readers)} note="Readers" />
          <Metric value={count(row.visits)} note="Reading visits" />
          <Metric value={count(row.listens)} note="Visits with audio" />
          <Metric value={count(row.searches)} note="Searches" />
        </Grid>
        <Text font="caption">Guest history stays on the device until sign-in.</Text>
      </VStack>
    </Card>
  );
}
