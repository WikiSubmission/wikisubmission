"use client";

import {
  Chip,
  ChipGroup,
  HStack,
  Pill,
  SearchField,
  Table,
  TableRow,
  Text,
  TextLink,
  VStack,
} from "@ws/ui";
import { useState } from "react";
import { count as n } from "../../../../../lib/format";
import { When } from "../../../_frame/local-time";
import { memberHref } from "../../../organization/members/links";
import { DeviceState } from "../device-state";
import { deviceHref } from "../links";
import type { Device } from "../reads";

/** What the table needs of a device, as plain data a layout can hand to a client component. */
export type DeviceRow = Pick<
  Device,
  "id" | "user_id" | "kind" | "label" | "owner" | "enabled" | "disabled_at" | "seen_at"
>;

type Standing = "off" | "refused";

const STANDINGS: ReadonlyArray<{ id: Standing; label: string }> = [
  { id: "off", label: "Off" },
  { id: "refused", label: "Refused" },
];

/** A device that is on has no standing: it draws no pill and is in neither State chip. */
const standingOf = (d: DeviceRow): Standing | null =>
  d.disabled_at ? "refused" : d.enabled ? null : "off";

/** Which column orders the rows, and which way: names run up from A, times down from the latest. */
interface Order {
  by: "name" | "seen";
  up: boolean;
}

/**
 * The devices the layout read, found by name or owner, narrowed by kind and by state (the ones
 * turned off or refused, each with how many), and ordered by a column's heading. Each device says
 * its kind and, when it is not taking notifications, its state beside its name, so neither needs a
 * column. Everything works on the rows already loaded, which the footer says are only the latest
 * when more exist. `kinds` are the kinds a device may be, in the order their chips stand; `cap` is
 * how many rows the read stops at.
 */
export function DeviceTable({
  rows,
  kinds,
  cap,
}: {
  rows: DeviceRow[];
  kinds: ReadonlyArray<{ id: string; label: string }>;
  cap: number;
}) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<string | null>(null);
  const [standing, setStanding] = useState<Standing | null>(null);
  const [order, setOrder] = useState<Order>({ by: "seen", up: false });
  const needle = query.trim().toLowerCase();
  const kindLabel = new Map(kinds.map((k) => [k.id, k.label]));
  const compare = (a: DeviceRow, b: DeviceRow) =>
    order.by === "name"
      ? a.label.localeCompare(b.label, "en-US", { numeric: true, sensitivity: "base" })
      : Date.parse(a.seen_at) - Date.parse(b.seen_at);
  const shown = rows
    .filter(
      (d) =>
        (!kind || d.kind === kind) &&
        (!standing || standingOf(d) === standing) &&
        (!needle ||
          d.label.toLowerCase().includes(needle) ||
          (d.owner ?? "Guest").toLowerCase().includes(needle)),
    )
    .sort((a, b) => (order.up ? compare(a, b) : compare(b, a)));
  const heading = (by: Order["by"]) => ({
    ...(order.by === by
      ? { direction: order.up ? ("ascending" as const) : ("descending" as const) }
      : {}),
    onSelect: () => setOrder(order.by === by ? { by, up: !order.up } : { by, up: by === "name" }),
  });
  return (
    <Table
      label="Devices"
      columns={[
        { key: "device", header: "Device", sort: heading("name") },
        { key: "owner", header: "Whose", wide: true },
        { key: "seen", header: "Last seen", kind: "mono", sort: heading("seen") },
      ]}
      toolbar={
        rows.length ? (
          <VStack className="w-full">
            <HStack className="w-full">
              <VStack width="sheet" className="min-w-0 flex-1">
                <SearchField
                  value={query}
                  onChange={setQuery}
                  placeholder="Find a device"
                  aria-label="Find a device by name or owner"
                />
              </VStack>
            </HStack>
            <ChipGroup label="Kind" visibleLabel>
              {kinds.map((k) => (
                <Chip
                  key={k.id}
                  selected={kind === k.id}
                  count={n(rows.filter((d) => d.kind === k.id).length)}
                  onClick={() => setKind(kind === k.id ? null : k.id)}
                >
                  {k.label}
                </Chip>
              ))}
            </ChipGroup>
            <ChipGroup label="State" visibleLabel>
              {STANDINGS.map((s) => (
                <Chip
                  key={s.id}
                  selected={standing === s.id}
                  count={n(rows.filter((d) => standingOf(d) === s.id).length)}
                  onClick={() => setStanding(standing === s.id ? null : s.id)}
                >
                  {s.label}
                </Chip>
              ))}
            </ChipGroup>
          </VStack>
        ) : undefined
      }
      footer={rows.length >= cap ? `The ${n(cap)} seen latest` : undefined}
      empty={rows.length ? "No device matches." : "No device has turned notifications on yet."}
    >
      {shown.map((d) => (
        <TableRow
          key={d.id}
          href={deviceHref(d.id)}
          cells={{
            device: (
              <span className="flex min-w-0 flex-col items-start py-xs">
                <HStack spacing="xs" className="min-w-0 max-w-full flex-wrap">
                  <span className="min-w-0 truncate">{d.label}</span>
                  <Pill size="small" tint="plum" className="shrink-0">
                    <Text as="span" font="badge" color="primary">
                      {kindLabel.get(d.kind) ?? d.kind}
                    </Text>
                  </Pill>
                  <DeviceState device={d} />
                </HStack>
              </span>
            ),
            owner:
              d.owner && d.user_id ? (
                <TextLink font="subhead" href={memberHref(d.user_id)}>
                  {d.owner}
                </TextLink>
              ) : (
                "Guest"
              ),
            seen: <When iso={d.seen_at} />,
          }}
        />
      ))}
    </Table>
  );
}
