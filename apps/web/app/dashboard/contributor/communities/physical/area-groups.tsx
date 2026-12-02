"use client";

import { Disclosure, EmptyState, HStack, VStack } from "@ws/ui";
import type { ReactNode } from "react";
import { usePhysicalSearch } from "./search";
import { matchesSearch } from "./search-match";
import { type AreaRow, SortedArea } from "./sorted-area";

/** One area of the world as the list draws it: its heading, what stands on it, and its places. */
export interface AreaGroup {
  id: string;
  title: string;
  /** The seal after the heading, where the viewer holds the area. */
  mark: ReactNode;
  /** Request to edit at the heading's end, where the viewer may ask. */
  aside: ReactNode;
  rows: AreaRow[];
}

/** Search communities across areas; each matching area can be folded. */
export function AreaGroups({ groups }: { groups: AreaGroup[] }) {
  const query = usePhysicalSearch();
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const shown = groups
    .map((group) => ({
      ...group,
      rows: group.rows.filter((row) => {
        return matchesSearch(`${row.label} ${row.place} ${row.countryName} ${group.title}`, query);
      }),
    }))
    .filter((group) => group.rows.length);
  return (
    <VStack spacing="lg">
      {shown.length ? (
        shown.map((g) => (
          <Disclosure
            key={g.id}
            heading="h3"
            defaultOpen
            summary={
              <HStack spacing="xs">
                {g.title}
                {g.mark}
              </HStack>
            }
          >
            <VStack spacing="md" className="pt-md">
              {g.aside}
              <SortedArea rows={g.rows} sortable={!words.length} />
            </VStack>
          </Disclosure>
        ))
      ) : (
        <EmptyState>No communities match.</EmptyState>
      )}
    </VStack>
  );
}
