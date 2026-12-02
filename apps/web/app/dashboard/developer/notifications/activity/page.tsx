import { Segmented, SegmentedItem, Table, TableRow, VStack } from "@ws/ui";
import { count } from "../../../../../lib/format";
import { requireTool, toolMeta } from "../../../_frame/access";
import { WhenSpan } from "../../../_frame/local-time";
import { Group } from "../../../_frame/tab-page";
import { DeliveryCounts, DeliveryGroupDetail } from "../delivery-status";
import { ACTIVITY_SORTS, type ActivitySort, activityHref } from "../links";
import {
  DELIVERY_STATUSES,
  type DeliveryGroup,
  type DeliveryStatus,
  deliveryGroups,
  GROUP_PAGE,
  streamLabel,
} from "../reads";
import { DeliveryHealth } from "./health";

export const metadata = toolMeta("notification-activity");

const FILTERS: ReadonlyArray<{ status?: DeliveryStatus; label: string }> = [
  { label: "All" },
  { status: "pending", label: "Waiting" },
  { status: "sent", label: "Sent" },
  { status: "missed", label: "Missed" },
  { status: "failed", label: "Failed" },
  { status: "cancelled", label: "Cancelled" },
];

/**
 * Where the section opens: how sending stands (`DeliveryHealth`), then the log of it.
 * What the worker planned and sent, one row a notification however many devices it went to,
 * newest due first, or in the order a heading gives (by when it was due, or by how many devices):
 * all of it, or one status chosen in the capsule. A row says when it was due, first to last where
 * each device took its own city's time, how many devices and how they stood, the exceptions first,
 * and opens to what it said and each device, its owner and why one failed. The status and the
 * order are kept in the address. The worker keeps a month.
 */
export default async function Deliveries({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; sort?: string }>;
}) {
  await requireTool("notification-activity");
  const { status: askedStatus, sort: askedSort } = await searchParams;
  const status = (DELIVERY_STATUSES as readonly string[]).includes(askedStatus ?? "")
    ? (askedStatus as DeliveryStatus)
    : undefined;
  const sort = (ACTIVITY_SORTS as readonly string[]).includes(askedSort ?? "")
    ? (askedSort as ActivitySort)
    : "due";
  const read = await deliveryGroups(status);
  // The database hands them newest last due first, so that order is left as it comes; the rest sort
  // the hundred read, since the database groups them and has no order of its own to offer. Due keys
  // on the last due, the value the database orders by, so the Due heading is the exact reverse of
  // the default; keying on the first due would leave a group that starts early and ends late in the
  // same place both ways.
  const up = sort.endsWith("-asc");
  const key = (g: DeliveryGroup) => (sort.startsWith("devices") ? g.total : Date.parse(g.lastDue));
  const groups =
    sort === "due" ? read : [...read].sort((a, b) => (up ? key(a) - key(b) : key(b) - key(a)));
  // A heading leads to its column's order, newest or most first; pressed again, the reverse.
  const heading = (by: "due" | "devices") => ({
    ...(sort === by
      ? { direction: "descending" as const }
      : sort === `${by}-asc`
        ? { direction: "ascending" as const }
        : {}),
    href: activityHref(status, sort === by ? (`${by}-asc` as const) : by),
  });
  return (
    <VStack spacing="xl">
      <DeliveryHealth />
      <Group id="log" title="Log">
        <VStack spacing="md">
          <Segmented aria-label="Status" className="self-start">
            {FILTERS.map((f) => (
              <SegmentedItem
                key={f.label}
                href={activityHref(f.status, sort)}
                scroll={false}
                selected={f.status === status}
              >
                {f.label}
              </SegmentedItem>
            ))}
          </Segmented>
          <Table
            label="Deliveries"
            expandable
            columns={[
              { key: "stream", header: "Notification" },
              {
                key: "due",
                header: "Due",
                kind: "mono",
                size: "fit",
                wide: true,
                sort: heading("due"),
              },
              {
                key: "devices",
                header: "Devices",
                kind: "mono",
                size: "fit",
                wide: true,
                sort: heading("devices"),
              },
              { key: "status", header: "Status", size: "fit" },
            ]}
            footer={groups.length === GROUP_PAGE ? `The latest ${GROUP_PAGE}` : undefined}
            empty={
              status ? "None with this status in the last month." : "Nothing planned or sent yet."
            }
          >
            {groups.map((g) => (
              <TableRow
                key={g.key}
                detail={<DeliveryGroupDetail group={g} />}
                cells={{
                  stream: streamLabel(g.stream, g.test),
                  due: <WhenSpan from={g.due} to={g.lastDue} />,
                  devices: count(g.total),
                  status: <DeliveryCounts counts={g.counts} />,
                }}
              />
            ))}
          </Table>
        </VStack>
      </Group>
    </VStack>
  );
}
