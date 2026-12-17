"use client";

import type { Returns } from "@ws/db";
import { Card, Grid, Metric, Text } from "@ws/ui";
import { useState } from "react";
import { count } from "../../../../lib/format";
import { ChartFrame, ChartRange } from "../../_frame/chart-frame";
import { Periods } from "./periods";

export function History({ periods }: { periods: Returns<"app_history_activity"> }) {
  const [days, setDays] = useState(7);
  const row = periods.find((r) => r.days === days) ?? periods[0];
  if (!row) return null;
  return (
    <Card>
      <ChartFrame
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
        controls={
          <ChartRange
            label="Account activity"
            options={periods.map((r) => ({
              value: r.days,
              label: r.days === 1 ? "Today" : `${r.days}d`,
            }))}
            value={row.days}
            onChange={setDays}
          />
        }
        footnote="A reader who uses both apps counts once. Guest history stays on the device until sign-in."
      >
        <Grid cols={4} base={2}>
          <Metric value={count(row.readers)} note="Readers" />
          <Metric value={count(row.visits)} note="Reading visits" />
          <Metric value={count(row.listens)} note="Visits with audio" />
          <Metric value={count(row.searches)} note="Searches" />
        </Grid>
      </ChartFrame>
    </Card>
  );
}
