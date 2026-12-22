"use client";

import { Breadcrumbs, HStack, Segmented, SegmentedItem } from "@ws/ui";
import type { ReactNode } from "react";
import { OVERVIEW } from "../../../lib/dashboard/tools";
import { DashboardBody, DashboardHeader } from "./dashboard-header";
import { useListAddress } from "./list-address";

/** Keep the overview's groups close at hand without another server read, the one shown in the address. */
export function OverviewSwitcher({
  groups,
  allNeeds,
}: {
  groups: { id: string; title: string; content: ReactNode; needs: ReactNode }[];
  allNeeds: ReactNode;
}) {
  const [{ group: selected }, set] = useListAddress(OVERVIEW.href, ["group"]);
  const current = groups.find((group) => group.id === selected);

  return (
    <>
      <DashboardHeader
        title={OVERVIEW.title}
        heading={<Breadcrumbs heading="hero" items={[{ label: OVERVIEW.title }]} />}
        lede={OVERVIEW.description}
      >
        <HStack className="min-w-0">
          <Segmented aria-label="Overview groups">
            <SegmentedItem as="button" selected={!current} onClick={() => set({ group: "" })}>
              All
            </SegmentedItem>
            {groups.map((group) => (
              <SegmentedItem
                as="button"
                key={group.id}
                selected={current?.id === group.id}
                onClick={() => set({ group: group.id })}
              >
                {group.title}
              </SegmentedItem>
            ))}
          </Segmented>
        </HStack>
      </DashboardHeader>
      <DashboardBody>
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
      </DashboardBody>
    </>
  );
}
