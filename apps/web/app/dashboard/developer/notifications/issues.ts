import "server-only";

import { toolById } from "../../../../lib/dashboard/tools";
import { count, dayOf } from "../../../../lib/format";
import { activityHref } from "./links";
import {
  attention,
  deliveryTotals,
  KIND_LABEL,
  latestPass,
  STOPPED_AFTER_MS,
  workerState,
} from "./reads";

/** One thing about notifications that needs someone, in words, opening where it is seen to. */
export interface Issue {
  name: string;
  text: string;
  href?: string;
}

/** Whether the worker is running: it was seen within the time it may go quiet. */
export const workerRunning = (worker: Awaited<ReturnType<typeof workerState>>) =>
  worker !== null && Date.now() - Date.parse(worker.seen_at) < STOPPED_AFTER_MS;

/**
 * What needs someone, from what the reads say: a stopped worker, a kind of device that takes
 * notifications with no sender for it, deliveries stuck sending or past due, a pass failing now,
 * and the day's words not written. The section's Status and the dashboard's Overview say the same
 * list, so it is made once.
 */
export function issuesOf({
  worker,
  alerts,
  pass,
}: {
  worker: Awaited<ReturnType<typeof workerState>>;
  alerts: Awaited<ReturnType<typeof attention>>;
  pass: Awaited<ReturnType<typeof latestPass>>;
}): Issue[] {
  const href = (id: Parameters<typeof toolById>[0]) => toolById(id).href;
  const running = workerRunning(worker);
  const can = new Set(worker?.senders ?? []);
  // A running worker that cannot reach a kind of device some take notifications on: its key is
  // missing, and those devices get nothing.
  const unserved = running
    ? Object.entries(alerts.devices).filter(([kind, n]) => n > 0 && !can.has(kind))
    : [];
  return [
    !running && {
      name: "Worker",
      text: worker ? "Stopped, nothing is sent" : "Never seen",
    },
    ...unserved.map(([kind, n]) => ({
      name: KIND_LABEL[kind] ?? kind,
      text: `No sender, ${count(n)} ${n === 1 ? "device gets" : "devices get"} nothing`,
      href: href("notification-devices"),
    })),
    alerts.stuck > 0 && {
      name: "Stuck",
      text: `${count(alerts.stuck)} sending for over ten minutes`,
      href: activityHref(),
    },
    alerts.overdue > 0 && {
      name: "Late",
      text: `${count(alerts.overdue)} past due and not sent`,
      href: activityHref("pending"),
    },
    pass?.ok === false && {
      name: "Passes",
      text: pass.error ? `The last pass failed. ${pass.error}` : "The last pass failed",
    },
    alerts.daysMissing.length > 0 && {
      name: "Words",
      text: `${alerts.daysMissing.map((d) => dayOf(d)).join(" and ")} (UTC) not written`,
      href: href("notification-content"),
    },
  ].filter((x): x is Issue => Boolean(x));
}

/** The same list read on its own, with the last day's sends, for the dashboard's Overview. */
export async function notificationIssues(): Promise<{
  issues: Issue[];
  totals: Awaited<ReturnType<typeof deliveryTotals>>;
}> {
  const [worker, totals, alerts, pass] = await Promise.all([
    workerState(),
    deliveryTotals(),
    attention(),
    latestPass(),
  ]);
  return { issues: issuesOf({ worker, alerts, pass }), totals };
}
