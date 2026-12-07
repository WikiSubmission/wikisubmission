import { HStack, Pill, Text, TextLink, VStack } from "@ws/ui";
import type { ReactNode } from "react";
import { count } from "../../../../lib/format";
import { When, WhenSpan } from "../../_frame/local-time";
import { memberHref } from "../../organization/members/links";
import { Inline } from "./inline-list";
import { deviceHref } from "./links";
import type { Delivery, DeliveryGroup } from "./reads";

/**
 * How a delivery stands, in a word: waiting, sending, sent, or how it did not go. Only a send
 * under way is live; a wait is quiet, as the rest are, and a failure is the exception.
 */
export function DeliveryStatusPill({ status }: { status: string }) {
  if (status === "failed")
    return (
      <Pill size="small" tone="danger">
        Failed
      </Pill>
    );
  if (status === "sending")
    return (
      <Pill size="small" tone="live">
        Sending
      </Pill>
    );
  return <Pill size="small">{WORD[status] ?? status}</Pill>;
}

/**
 * When a delivery was due, what it said, and, when it did not go, why: a row's detail beneath it,
 * and on a phone, where the Due column is hidden, the way to its time.
 */
export function DeliveryDetail({
  delivery,
}: {
  delivery: Pick<Delivery, "title" | "body" | "last_error" | "attempts" | "due_at">;
}) {
  return (
    <VStack spacing="xs" className="py-xs">
      <Text font="caption">
        Due <When iso={delivery.due_at} />
      </Text>
      {delivery.title ? <Text font="label">{delivery.title}</Text> : null}
      {delivery.body ? <Text font="subhead">{delivery.body}</Text> : null}
      {delivery.last_error ? (
        <Text font="caption" color="danger" className="break-words">
          {delivery.last_error}
        </Text>
      ) : null}
      {delivery.attempts > 1 ? <Text font="caption">{`${delivery.attempts} attempts`}</Text> : null}
    </VStack>
  );
}

/** The exceptions a notification's row marks; the rest are the norm, and its count says them. */
const EXCEPTIONS = ["failed", "missed"] as const;
const WORD: Record<string, string> = {
  failed: "Failed",
  missed: "Missed",
  pending: "Waiting",
  sending: "Sending",
  sent: "Sent",
  cancelled: "Cancelled",
};

/**
 * A notification's exceptions, counted: "1 Failed", "2 Missed". What went as it should is the
 * norm and draws nothing; the row's own count says how many there were.
 */
export function DeliveryCounts({ counts }: { counts: Partial<Record<string, number>> }) {
  const shown = EXCEPTIONS.filter((s) => counts[s]);
  if (!shown.length) return null;
  return (
    <HStack spacing="xs" wrap>
      {shown.map((s) => (
        <Pill key={s} size="small" tone={s === "failed" ? "danger" : "quiet"}>
          {`${count(counts[s] ?? 0)} ${WORD[s]}`}
        </Pill>
      ))}
    </HStack>
  );
}

/** One line of a notification's detail: its name, then its value inline. */
export function Line({ name, children }: { name: string; children: ReactNode }) {
  return (
    <Text font="subhead" className="break-words">
      <Text as="span" font="subhead" color="secondary">
        {`${name} `}
      </Text>
      {children}
    </Text>
  );
}

/**
 * One notification beneath its row, collated so a send to thousands reads as one to two: when it
 * was due, what it said, then whom it went to and on which devices, each named once and inline,
 * an account opening its member card and a device its sheet, both over Activity; and why any
 * failed, each reason once with how many it stopped.
 */
export function DeliveryGroupDetail({ group }: { group: DeliveryGroup }) {
  const people = new Map<string, { id: string; name: string }>();
  const devices: Array<{ key: string; node: ReactNode }> = [];
  for (const d of group.devices) {
    if (d.owner) people.set(d.owner.id, d.owner);
    devices.push({
      key: d.id,
      node: (
        <TextLink font="subhead" href={deviceHref(d.endpoint)}>
          {d.label}
        </TextLink>
      ),
    });
  }
  // A large send names its first devices and their owners; the rest are counted, not named.
  const unnamed = group.total - devices.length;
  if (unnamed > 0) devices.push({ key: "rest", node: `${count(unnamed)} not named here` });
  const to: Array<{ key: string; node: ReactNode }> = [...people.values()].map((p) => ({
    key: p.id,
    node: (
      <TextLink font="subhead" href={memberHref(p.id)}>
        {p.name}
      </TextLink>
    ),
  }));
  const others = group.people - people.size;
  if (others > 0)
    to.push({ key: "others", node: `${count(others)} ${others === 1 ? "other" : "others"}` });
  const guests = group.guests;
  if (guests)
    to.push({ key: "guests", node: `${count(guests)} ${guests === 1 ? "guest" : "guests"}` });
  return (
    <VStack spacing="sm" className="py-xs">
      <VStack spacing="xs">
        <Text font="caption">
          Due <WhenSpan from={group.due} to={group.lastDue} />
          {group.lastDue !== group.due ? ", each device at its own city's time" : null}
        </Text>
        {group.late !== null ? <Text font="caption">{lateness(group.late)}</Text> : null}
        {group.title ? <Text font="label">{group.title}</Text> : null}
        {group.body ? <Text font="subhead">{group.body}</Text> : null}
      </VStack>
      <VStack spacing="xs">
        {to.length ? (
          <Line name="To">
            <Inline items={to} />
          </Line>
        ) : null}
        <Line name="On">
          <Inline items={devices} />
        </Line>
        {Object.entries(group.errors).map(([error, n]) => (
          <Text key={error} font="caption" color="danger" className="break-words">
            {n > 1 ? `${error} (${count(n)})` : error}
          </Text>
        ))}
      </VStack>
    </VStack>
  );
}

/** How close to their own times the sends went, by the furthest any went past its time. */
function lateness(seconds: number) {
  if (seconds <= 60) return "Each sent within a minute of its time.";
  const minutes = Math.ceil(seconds / 60);
  return `Each sent within ${count(minutes)} minutes of its time.`;
}
