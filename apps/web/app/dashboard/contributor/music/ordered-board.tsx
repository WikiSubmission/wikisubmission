"use client";

import { Table, type TableColumn, TableRow, VStack } from "@ws/ui";
import type { ReactNode } from "react";
import { Failure } from "../../../../components/failure";
import { useDragOrder } from "../../_frame/drag-order";
import { useEditAccess } from "../../_frame/edit-access";
import { reorderMusic } from "./actions";

export interface OrderedRow {
  id: string;
  href: string;
  /** What the grip calls it: its name. */
  name: string;
  cells: Record<string, ReactNode>;
}

/**
 * The artists or the genres in the order listeners meet them, each dragged into place by its grip,
 * as the Library's shelves are; the order is saved as a row lands.
 */
export function OrderedBoard({
  kind,
  label,
  columns,
  rows,
  toolbar,
  empty,
  emptyAction,
}: {
  kind: "artists" | "genres";
  label: string;
  columns: TableColumn[];
  rows: OrderedRow[];
  toolbar?: ReactNode;
  empty: string;
  emptyAction?: ReactNode;
}) {
  const order = useDragOrder(rows, {
    shape: rows.map((r) => `${r.id}:${r.name}`).join("|"),
    name: (r) => r.name,
    save: (ids) => reorderMusic(kind, ids),
  });
  // Read only where the viewer holds no grant for this part (`EditGate`): no grip column.
  const draggable = useEditAccess() && rows.length > 1;
  return (
    <VStack spacing="sm" alignment="leading">
      <Table
        label={label}
        columns={[
          ...(draggable ? [{ key: "grip", header: "", kind: "control" as const }] : []),
          ...columns,
        ]}
        toolbar={toolbar}
        empty={empty}
        emptyAction={emptyAction}
      >
        {order.ordered.map((r) => (
          <TableRow
            key={r.id}
            href={r.href}
            selected={order.landing(r.id)}
            {...(order.dragging === r.id ? { className: "opacity-disabled" } : {})}
            rowProps={draggable ? order.target(r.id) : {}}
            cells={{ ...(draggable ? { grip: order.grip(r) } : {}), ...r.cells }}
          />
        ))}
      </Table>
      {order.why ? <Failure why={order.why} /> : null}
    </VStack>
  );
}
