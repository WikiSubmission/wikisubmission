"use client";

import { HStack, Pill, Select, Table, TableRow, TextLink, VStack } from "@ws/ui";
import { useState } from "react";
import { count as n } from "../../../../../lib/format";
import { DashboardSearch } from "../../../_frame/dashboard-search";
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

/** A device that is on has no standing: it draws no pill and is in neither status filter. */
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
 * when more exist. `kinds` are the kinds a device may be, in the order they appear; `cap` is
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
  const [owner, setOwner] = useState("");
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
        (!owner || (owner === "guest" ? !d.user_id : !!d.user_id)) &&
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
        { key: "owner", header: "Owner", wide: true },
        { key: "seen", header: "Last seen", kind: "mono", sort: heading("seen") },
      ]}
      toolbar={
        rows.length ? (
          <VStack className="w-full">
            <HStack className="w-full">
              <DashboardSearch
                value={query}
                onChange={setQuery}
                placeholder="Find by name or owner"
                aria-label="Find a device by name or owner"
              />
            </HStack>
            <HStack wrap spacing="sm">
              <Select
                aria-label="Account link"
                value={owner}
                onChange={(e) => setOwner(e.currentTarget.value)}
              >
                <option value="">All devices</option>
                <option value="guest">
                  Guest ({n(rows.filter((d) => d.user_id === null).length)})
                </option>
                <option value="account">
                  Account linked ({n(rows.filter((d) => d.user_id).length)})
                </option>
              </Select>
              <Select
                aria-label="Device type"
                value={kind ?? ""}
                onChange={(e) => setKind(e.currentTarget.value || null)}
              >
                <option value="">All types</option>
                {kinds.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.label} ({n(rows.filter((d) => d.kind === k.id).length)})
                  </option>
                ))}
              </Select>
              <Select
                aria-label="Notification status"
                value={standing ?? ""}
                onChange={(e) =>
                  setStanding(STANDINGS.find((s) => s.id === e.currentTarget.value)?.id ?? null)
                }
              >
                <option value="">All statuses</option>
                {STANDINGS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label} ({n(rows.filter((d) => standingOf(d) === s.id).length)})
                  </option>
                ))}
              </Select>
            </HStack>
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
                  <span className="min-w-0 break-words">{d.label}</span>
                  <Pill size="small" className="shrink-0">
                    {kindLabel.get(d.kind) ?? d.kind}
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
