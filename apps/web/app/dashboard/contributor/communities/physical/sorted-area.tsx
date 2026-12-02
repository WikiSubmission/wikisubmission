"use client";

import { CheckSeal, Flag, Pill, Table, TableRow, Text, VStack } from "@ws/ui";
import { Failure } from "../../../../../components/failure";
import { count } from "../../../../../lib/format";
import { useDragOrder } from "../../../_frame/drag-order";
import { useEditAccess } from "../../../_frame/edit-access";
import { reorderCommunities } from "../actions/community";
import { communityHref } from "../links";

/** A community as the area's table shows it, taken ready from the server. */
export interface AreaRow {
  id: string;
  country: string;
  countryName: string;
  label: string;
  /** Held on its own, not through its area. */
  held: boolean;
  place: string;
  /** How many gatherings and people to reach it has; none of either reads as None. */
  gatherings: number;
  contacts: number;
  published: boolean;
}

/** A count as the table says it. */
function Held({ n }: { n: number }) {
  return n ? count(n) : "None";
}

/**
 * One area's communities, in the order the public page keeps. A row is dragged by its grip into
 * its place, or moved with the arrow keys, and the order is saved as it lands: the public page
 * then lists the area's places in it within each country, so a place can be put after another
 * whatever their states. A row opens the community's sheet. While the list is narrowed
 * (`sortable` off) nothing is dragged, since a place among some of the rows is not a place among
 * all of them.
 */
export function SortedArea({ rows, sortable = true }: { rows: AreaRow[]; sortable?: boolean }) {
  const editsHere = useEditAccess() && sortable;
  const order = useDragOrder(rows, {
    shape: JSON.stringify(rows),
    name: (r) => r.label,
    save: reorderCommunities,
  });
  return (
    <VStack spacing="sm" alignment="leading">
      <Table
        label="Communities"
        columns={[
          ...(editsHere ? [{ key: "grip", header: "", kind: "control" as const }] : []),
          { key: "name", header: "Community" },
          { key: "place", header: "Place", size: "flex", wide: true },
          {
            key: "gatherings",
            header: "Gatherings",
            kind: "mono",
            alignment: "trailing",
            wide: true,
          },
          { key: "contacts", header: "Contacts", kind: "mono", alignment: "trailing", wide: true },
          { key: "published", header: "", kind: "control", alignment: "trailing" },
        ]}
      >
        {order.ordered.map((c) => (
          <TableRow
            key={c.id}
            href={communityHref(c.id)}
            selected={order.landing(c.id)}
            {...(order.dragging === c.id ? { className: "opacity-disabled" } : {})}
            rowProps={editsHere ? order.target(c.id) : {}}
            cells={{
              ...(editsHere ? { grip: order.grip(c) } : {}),
              name: (
                <span className="flex min-w-0 items-center gap-xs py-xs">
                  <Flag country={c.country} name={c.countryName} />
                  <span className="flex min-w-0 flex-col items-start">
                    <span className="max-w-full truncate">{c.label}</span>
                    {c.held ? (
                      <Pill size="small">
                        <CheckSeal className="size-sm" />
                        <Text as="span" font="badge" color="secondary">
                          You manage
                        </Text>
                      </Pill>
                    ) : null}
                  </span>
                </span>
              ),
              place: c.place,
              gatherings: <Held n={c.gatherings} />,
              contacts: <Held n={c.contacts} />,
              published: c.published ? (
                <Pill size="small" tone="success">
                  Public
                </Pill>
              ) : null,
            }}
          />
        ))}
      </Table>
      {order.why ? <Failure why={order.why} /> : null}
    </VStack>
  );
}
