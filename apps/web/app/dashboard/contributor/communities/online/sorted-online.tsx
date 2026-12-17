"use client";

import { BrandGlyph, HStack, Pill, Table, TableRow, Text, VStack } from "@ws/ui";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Failure } from "../../../../../components/failure";
import { useDragOrder } from "../../../_frame/drag-order";
import { useEditAccess } from "../../../_frame/edit-access";
import { TrailAside } from "../../../_frame/tool-panel";
import { reorderOnline } from "../actions/online";
import { isPlatform, type Online, platformLabel } from "../fields";
import { onlineHref } from "../links";

/** The groups in their own order, which the public page keeps; ties by name. */
const byOrder = (a: Online, b: Online) => a.position - b.position || a.name.localeCompare(b.name);

/**
 * The groups as one table, in their own order, which the public page keeps. A row is dragged
 * by its grip into its place: the row in hand fades, the row it is over takes the wash as the
 * place it will land, and the order is saved as it lands, going back with the reason if the save
 * fails. A row opens the group's sheet; Not public stands after the name of one the public page
 * does not show, and Add beneath. Nothing to sort by: the table is short, and the order is the
 * point.
 */
export function SortedOnline({
  rows,
  names,
  add,
}: {
  rows: Online[];
  names: Record<string, string>;
  add: ReactNode;
}) {
  const path = usePathname();
  // Read only where the viewer holds no grant for this part (`EditGate`): no grip and no drag.
  const editsHere = useEditAccess();
  // Sorted afresh each render, which `shape` lets the hook see past.
  const order = useDragOrder([...rows].sort(byOrder), {
    shape: JSON.stringify(rows),
    name: (o) => o.name,
    save: reorderOnline,
  });
  return (
    <VStack spacing="sm" alignment="leading">
      <Table
        label="Online communities"
        columns={[
          ...(editsHere ? [{ key: "grip", header: "", kind: "control" as const }] : []),
          // The group names the row, so the grip before it stays a fitted control.
          { key: "name", header: "Group", name: true, wrap: true },
          { key: "platform", header: "Platform", size: "fit" },
        ]}
        empty="No groups yet."
        emptyAction={add}
      >
        {order.ordered.map((o) => (
          <TableRow
            key={o.id}
            href={onlineHref(o.id)}
            selected={path === onlineHref(o.id) || order.landing(o.id)}
            {...(order.dragging === o.id ? { className: "opacity-disabled" } : {})}
            rowProps={editsHere ? order.target(o.id) : {}}
            cells={{
              ...(editsHere ? { grip: order.grip(o) } : {}),
              name: (
                <span className="flex min-w-0 flex-col">
                  <span className="flex min-w-0 flex-wrap items-center gap-xs">
                    <span className="min-w-0 text-pretty">{o.name}</span>
                    {o.published ? null : <Pill size="small">Not public</Pill>}
                  </span>
                  {o.community_id ? (
                    <Text as="span" font="caption" color="tertiary">
                      {names[o.community_id] ?? o.community_id}
                    </Text>
                  ) : null}
                </span>
              ),
              platform: (
                <HStack as="span" spacing="xs">
                  {isPlatform(o.platform) ? <BrandGlyph brand={o.platform} size="text" /> : null}
                  {platformLabel(o.platform)}
                </HStack>
              ),
            }}
          />
        ))}
      </Table>
      {order.why ? <Failure why={order.why} /> : null}
      {rows.length ? <TrailAside>{add}</TrailAside> : null}
    </VStack>
  );
}
