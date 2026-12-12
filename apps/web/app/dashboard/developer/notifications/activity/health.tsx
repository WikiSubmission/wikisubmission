import "server-only";

import { Card, Fact, Facts, Grid, TrendLine, VStack } from "@ws/ui";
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
  CHANNELS,
  type Channel,
  comingUp,
  deliveryTotals,
  latestPass,
  sentByDay,
  streamLabel,
  workerState,
} from "../reads";

/**
 * How sending stands, at the head of Activity, where the section opens: what needs someone,
 * only when something does; the last day's outcomes, pushes and emails together, a failure in the
 * danger ink; each way out and whether the worker can send by it; a bar a day of what was sent;
 * and what goes out next, only when something is due. The log beneath it is the same activity, a
 * notification a row.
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
  const running = workerRunning(worker);
  const can = new Set(worker?.senders ?? []);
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
        </Grid>
      </Group>
      {/* A stopped worker sends by none of them, as Needs attention already says. */}
      {running ? (
        <Group id="senders" title="Senders">
          <Facts label="Senders">
            {(Object.keys(CHANNELS) as Channel[]).map((c) => (
              <Fact key={c} name={CHANNELS[c].label} href={activityHref(undefined, undefined, c)}>
                {can.has(CHANNELS[c].kind) ? (worker?.dry_run ? "Logging only" : "Sending") : "Off"}
              </Fact>
            ))}
          </Facts>
        </Group>
      ) : null}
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
              detail:
                [
                  d.emails ? `${count(d.emails)} by email` : "",
                  d.tests ? `${count(d.tests)} Pings` : "",
                ]
                  .filter(Boolean)
                  .join(", ") || undefined,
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
