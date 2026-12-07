import "server-only";

import { Card, Fact, Facts, Grid, TrendLine, VStack } from "@ws/ui";
import { deliveryOutcomes } from "../../../../../lib/dashboard/delivery-outcomes";
import { count, dayOf } from "../../../../../lib/format";
import { When } from "../../../_frame/local-time";
import { NeedList } from "../../../_frame/need-list";
import { Peak } from "../../../_frame/peak";
import { Group } from "../../../_frame/tab-page";
import { issuesOf } from "../issues";
import { activityHref } from "../links";
import {
  attention,
  comingUp,
  deliveryTotals,
  latestPass,
  sentByDay,
  streamLabel,
  workerState,
} from "../reads";

/**
 * How sending stands, at the head of Activity, where the section opens: what needs someone,
 * only when something does; the last day's outcomes, a failure in the danger ink, and emails that
 * failed only when some did; a bar a day of what was sent; and what goes out next, only when
 * something is due. The log beneath it is the same activity, a notification a row.
 */
export async function DeliveryHealth() {
  const [worker, totals, pass, next, alerts, daily] = await Promise.all([
    workerState(),
    deliveryTotals(),
    latestPass(),
    comingUp(3),
    attention(),
    sentByDay(),
  ]);
  const issues = issuesOf({ worker, alerts, pass });
  const outcomes = deliveryOutcomes(totals);
  const mails = alerts.emailsFailed;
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
        <Grid cols={mails ? 2 : 3} lg={mails ? 4 : 3} base={1}>
          <Peak
            value={count(totals.sent)}
            note="Sent, due in the last day"
            href={activityHref("sent")}
          />
          <Peak
            value={outcomes.failedShare ?? "0%"}
            note={`Failed of ${count(outcomes.total)} due in the last day`}
            danger={totals.failed > 0}
            href={activityHref("failed")}
          />
          <Peak
            value={count(totals.missed)}
            note="Missed, due in the last day"
            href={activityHref("missed")}
          />
          {mails ? (
            <Peak
              value={count(mails)}
              note={`${mails === 1 ? "Email" : "Emails"} failed in the last day`}
              danger
            />
          ) : null}
        </Grid>
      </Group>
      <Group id="by-day" title="Sent by day">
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
      </Group>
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
