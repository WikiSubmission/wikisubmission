"use client";

import { EmptyState, Table, type TableColumn, TableRow, VStack } from "@ws/ui";
import type { ReactNode } from "react";
import { Group } from "../../../_frame/tab-page";
import { usePhysicalSearch } from "./search";
import { matchesSearch } from "./search-match";

export interface SearchGroup {
  id: string;
  title: string;
  rows: { id: string; href?: string; search: string; cells: Record<string, ReactNode> }[];
}

/** Region tables filtered by the search above the views. */
export function SearchableGroups({
  groups,
  columns,
  label,
  empty,
  grouped = true,
}: {
  groups: SearchGroup[];
  columns: TableColumn[];
  label: string;
  empty: string;
  grouped?: boolean;
}) {
  const query = usePhysicalSearch();
  const shown = groups
    .map((group) => ({
      ...group,
      rows: group.rows.filter((row) => matchesSearch(`${group.title} ${row.search}`, query)),
    }))
    .filter((group) => group.rows.length);
  if (!shown.length) return <EmptyState>{query.trim() ? "No matches." : empty}</EmptyState>;
  return (
    <VStack spacing="lg">
      {shown.map((group) => {
        const table = (
          <Table
            key={group.id}
            label={grouped ? `${label}, ${group.title}` : label}
            columns={columns}
          >
            {group.rows.map((row) => (
              <TableRow key={row.id} {...(row.href ? { href: row.href } : {})} cells={row.cells} />
            ))}
          </Table>
        );
        return grouped ? (
          <Group key={group.id} id={group.id} title={group.title}>
            {table}
          </Group>
        ) : (
          <div key={group.id}>{table}</div>
        );
      })}
    </VStack>
  );
}
