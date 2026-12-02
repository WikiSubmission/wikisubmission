import "server-only";

import { Card, Fact, Facts, Grid, Text, TrendLine, VStack } from "@ws/ui";
import { deliveryOutcomes } from "../../../../../lib/dashboard/delivery-outcomes";
import { count, dayOf } from "../../../../../lib/format";
import { When } from "../../../_frame/local-time";
import { NeedList } from "../../../_frame/need-list";
import { Peak } from "../../../_frame/peak";
import { Group } from "../../../_frame/tab-page";
import { issuesOf, workerRunning } from "../issues";
import { activityHref } from "../links";
import {
  attention,
  comingUp,
  deliveryTotals,
  deviceTotals,
  emailReach,
  latestPass,
  sentByDay,
  streamLabel,
  workerState,
} from "../reads";

/**
 * How sending stands, at the head of Activity, where the section opens: what needs someone,
 * only when something does; one line of where things are (sent, due in the last day, due in the next
 * hour, the devices and inboxes reached), said in words since the worker's state changes what it
 * means; a bar a day of what was sent; and what goes out next, only when something is due. The
 * log beneath it is the same activity, a notification a row.
 */
export async function DeliveryHealth() {
  const [worker, totals, devices, pass, next, alerts, inboxes, daily] = await Promise.all([
    workerState(),
    deliveryTotals(),
    deviceTotals(),
    latestPass(),
    comingUp(3),
    attention(),
    emailReach(),
    sentByDay(),
  ]);
  const running = workerRunning(worker);
  const on = Object.values(devices.on).reduce((a, b) => a + b, 0);
  const issues = issuesOf({ worker, alerts, pass });
  const outcomes = deliveryOutcomes(totals);
  const standing = [
    running
      ? `${count(totals.sent)} sent, due in the last day`
      : `${count(totals.sent)} sent, due in the last day, and the worker has stopped`,
    `${count(totals.pending)} due in the next hour`,
    `${count(on)} ${on === 1 ? "device" : "devices"}`,
    `${count(inboxes)} ${inboxes === 1 ? "inbox" : "inboxes"}`,
  ].join(", ");
  return (
    <VStack spacing="lg">
      {issues.length ? (
        <Group id="attention" title="Needs attention">
          <NeedList
            label="Needs attention"
            needs={issues.map((i) => ({ id: i.name, where: i.name, words: i.text, href: i.href }))}
          />
        </Group>
      ) : null}
      <Group id="outcomes" title="Delivery outcomes">
        <Grid cols={3} base={1}>
          <Peak
            value={count(totals.sent)}
            note="Sent, due in the last day"
            href={activityHref("sent")}
          />
          <Peak
            value={outcomes.failedShare ?? "--"}
            note={`${count(totals.failed)} failed of ${count(outcomes.total)} sent, failed and missed, due in the last day`}
            href={activityHref("failed")}
          />
          <Peak
            value={count(totals.missed)}
            note="Missed, due in the last day"
            href={activityHref("missed")}
          />
        </Grid>
        {alerts.emailsFailed ? (
          <Text font="caption">{`${count(alerts.emailsFailed)} emails failed in the last day.`}</Text>
        ) : null}
      </Group>
      <VStack spacing="sm">
        <Text font="subhead" color="secondary">
          {standing}
        </Text>
        <Card>
          <TrendLine
            details
            label={`Sent on each of the last ${daily.length} days`}
            bars={daily.map((d) => ({
              key: d.date,
              value: d.sent,
              text: `${count(d.sent)} sent`,
              label: dayOf(d.date),
              detail: d.tests ? `${count(d.tests)} of them Pings` : undefined,
              tone: d.sent > 0 ? "accent" : "quiet",
            }))}
          />
        </Card>
      </VStack>
      {next.length ? (
        <Group id="next" title="Coming up">
          <Facts label="Coming up">
            {next.map((n) => (
              <Fact
                key={`${n.stream}-${n.due}`}
                name={<When iso={n.due} />}
                href={activityHref("pending")}
              >
                {`${streamLabel(n.stream, n.test)}, ${count(n.devices)} ${n.devices === 1 ? "device" : "devices"}`}
              </Fact>
            ))}
          </Facts>
        </Group>
      ) : null}
    </VStack>
  );
}
