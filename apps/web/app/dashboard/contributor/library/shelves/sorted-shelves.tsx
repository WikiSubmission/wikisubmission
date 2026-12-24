"use client";

import type { LibrarySection, Row } from "@ws/db";
import { ChevronGlyph, HStack, NavLink, Table, TableRow, Text, VStack } from "@ws/ui";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Failure } from "../../../../../components/failure";
import { toolById } from "../../../../../lib/dashboard/tools";
import { count } from "../../../../../lib/format";
import { useDragOrder } from "../../../_frame/drag-order";
import { useEditAccess } from "../../../_frame/edit-access";
import { reorderShelves } from "../actions/shelves";
import { shelfHref } from "../links";
import { SORT_LABELS } from "./sorts";

type Shelf = Row<"library_shelves">;

/** Siblings in their own order, which the Library keeps; ties by name. */
const byOrder = (a: Shelf, b: Shelf) => a.position - b.position || a.title.localeCompare(b.title);

/** A shelf's siblings dragged into place: the sections are one run, each section's series another. */
function useOrder<T extends Shelf>(rows: T[]) {
  // Sorted afresh each render, which `shape` lets the hook see past.
  const sorted = [...rows].sort(byOrder);
  return useDragOrder(sorted, {
    shape: rows.map((s) => `${s.id}:${s.position}:${s.title}`).join("|"),
    name: (s) => s.title,
    save: reorderShelves,
  });
}

/** A section's series as a table, each dragged into place by its grip. */
function SeriesTable({
  section,
  counts,
}: {
  section: LibrarySection;
  counts: Record<string, number>;
}) {
  const path = usePathname();
  const rows = section.series.length ? section.series : [section];
  const order = useOrder(rows);
  // Read only where the viewer holds no grant for this part (`EditGate`): no grip column.
  const draggable = useEditAccess() && section.series.length > 1;
  return (
    <VStack spacing="sm" alignment="leading">
      <Table
        label={section.title}
        columns={[
          ...(draggable ? [{ key: "grip", header: "", kind: "control" as const }] : []),
          {
            key: "title",
            header: section.series.length ? "Series" : "Shelf",
            name: true,
            wrap: true,
          },
          { key: "sort", header: "Order", size: "fit", wide: true },
          { key: "works", header: "Works", kind: "control", alignment: "trailing" },
        ]}
      >
        {order.ordered.map((shelf) => (
          <TableRow
            key={shelf.id}
            href={shelfHref(shelf.id)}
            selected={
              path === shelfHref(shelf.id) ||
              (order.over === shelf.id && order.dragging !== shelf.id)
            }
            {...(order.dragging === shelf.id ? { className: "opacity-disabled" } : {})}
            rowProps={draggable ? order.target(shelf.id) : {}}
            cells={{
              ...(draggable ? { grip: order.grip(shelf) } : {}),
              title: shelf.title,
              sort: SORT_LABELS[shelf.sort] ?? shelf.sort,
              works: (
                <NavLink
                  aria-label={`View works on ${shelf.title}`}
                  font="subhead"
                  className="gap-xs tabular-nums"
                  href={`${toolById("library-works").href}?${new URLSearchParams({ section: section.slug, ...(shelf.id !== section.id ? { shelf: shelf.slug } : {}) })}`}
                >
                  {count(counts[shelf.id] ?? 0)}
                  <ChevronGlyph aria-hidden color="secondary" />
                </NavLink>
              ),
            }}
          />
        ))}
      </Table>
      {order.why ? <Failure why={order.why} /> : null}
    </VStack>
  );
}

/**
 * The sections in their own order, each a group with its series beneath. Its heading opens the
 * section, led by the grip that drags it, as a row's grip leads the row, onto another section's
 * group, which takes the fill as the place it will land; its series are dragged among themselves
 * in its table, and its own Add (a series) stands at the end of its heading, as every group's does.
 */
export function SortedShelves({
  sections,
  counts,
  actions,
}: {
  sections: LibrarySection[];
  counts: Record<string, number>;
  /** Each section's own Add, at the end of its heading, by section id. */
  actions: Record<string, ReactNode>;
}) {
  const order = useOrder(sections);
  const ordered = order.ordered;
  return (
    <VStack spacing="lg">
      {ordered.map((s) => (
        <div
          key={s.id}
          {...order.target(s.id)}
          className={
            order.over === s.id && order.dragging !== s.id
              ? "-m-sm rounded-card bg-fill p-sm"
              : order.dragging === s.id
                ? "opacity-disabled"
                : undefined
          }
        >
          <VStack as="section" aria-labelledby={`section-${s.slug}`} spacing="md">
            <HStack spacing="xs">
              {sections.length > 1 ? order.grip(s) : null}
              <Text as="h2" id={`section-${s.slug}`} font="heading">
                <NavLink
                  href={shelfHref(s.id)}
                  font="heading"
                  color="primary"
                  className="items-baseline gap-xs"
                >
                  {s.title}
                  <ChevronGlyph color="secondary" className="heading-chevron" aria-hidden />
                </NavLink>
              </Text>
              {actions[s.id] ? <div className="ms-auto">{actions[s.id]}</div> : null}
            </HStack>
            <SeriesTable section={s} counts={counts} />
          </VStack>
        </div>
      ))}
      {order.why ? <Failure why={order.why} /> : null}
    </VStack>
  );
}
