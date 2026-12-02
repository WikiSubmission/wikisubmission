"use client";

import { HStack, Segmented, SegmentedItem, VStack } from "@ws/ui";
import { type ReactNode, useState } from "react";

/** Keep the overview's groups close at hand without another server read. */
export function OverviewSwitcher({
  groups,
  allNeeds,
}: {
  groups: { id: string; title: string; content: ReactNode; needs: ReactNode }[];
  allNeeds: ReactNode;
}) {
  const [selected, setSelected] = useState("all");
  const current = groups.find((group) => group.id === selected);

  return (
    <VStack spacing="lg">
      <HStack className="min-w-0">
        <Segmented aria-label="Overview groups">
          <SegmentedItem
            as="button"
            selected={selected === "all"}
            onClick={() => setSelected("all")}
          >
            All
          </SegmentedItem>
          {groups.map((group) => (
            <SegmentedItem
              as="button"
              key={group.id}
              selected={selected === group.id}
              onClick={() => setSelected(group.id)}
            >
              {group.title}
            </SegmentedItem>
          ))}
        </Segmented>
      </HStack>
      {current ? (
        <>
          {current.needs}
          {current.content}
        </>
      ) : (
        <>
          {allNeeds}
          {groups.map((group) => group.content)}
        </>
      )}
    </VStack>
  );
}
