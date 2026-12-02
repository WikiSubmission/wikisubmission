"use client";

import { SearchField, Segmented, SegmentedItem, Text, VStack } from "@ws/ui";
import { type ReactNode, useState } from "react";
import { toolById } from "../../../../../lib/dashboard/tools";
import { useBaseView } from "../../../_frame/record-sheet";
import { everyContactHref, everyLocationHref, everyVicinityHref, physicalViews } from "../links";
import { PhysicalSearch } from "./search";

const VIEWS = [
  { href: toolById("physical").href, label: "Communities" },
  { href: everyContactHref, label: "Contacts" },
  { href: everyLocationHref, label: "Addresses" },
  { href: everyVicinityHref, label: "Vicinities" },
] as const;

/**
 * Physical's four views under Your community, chosen as the public Communities page chooses
 * Physical and Online: a segmented capsule of glass, each view an address. Communities lists the
 * places, Contacts the people to reach, Addresses where they gather, each by region, Vicinities
 * the wider places communities share, each label
 * with its count after it in the secondary ink. A record's
 * sheet rises over the view it was opened from, which stays chosen beneath it.
 */
export function PhysicalViews({
  counts,
  communities,
  contacts,
  addresses,
  vicinities,
}: {
  /** How many each view lists, in the views' order. */
  counts: readonly [number, number, number, number];
  communities: ReactNode;
  contacts: ReactNode;
  addresses: ReactNode;
  vicinities: ReactNode;
}) {
  const view = useBaseView(VIEWS[0].href, physicalViews);
  const [queries, setQueries] = useState<Record<string, string>>({});
  const query = queries[view] ?? "";
  const placeholder =
    view === everyContactHref
      ? "Find a contact"
      : view === everyLocationHref
        ? "Find an address"
        : view === everyVicinityHref
          ? "Find a vicinity"
          : "Find a community";
  return (
    <VStack spacing="md">
      <Segmented aria-label="Physical" size="large" className="self-start">
        {VIEWS.map((v, i) => (
          <SegmentedItem
            key={v.href}
            as="button"
            onClick={() => window.history.pushState(null, "", v.href)}
            selected={v.href === view}
            aria-label={`${v.label}, ${counts[i]}`}
          >
            {v.label}
            <Text as="span" font="label-sm" color="secondary" className="ms-xs tabular-nums">
              {counts[i]}
            </Text>
          </SegmentedItem>
        ))}
      </Segmented>
      <SearchField
        value={query}
        onChange={(value) => setQueries((prior) => ({ ...prior, [view]: value }))}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      <PhysicalSearch.Provider value={query}>
        {view === everyContactHref
          ? contacts
          : view === everyLocationHref
            ? addresses
            : view === everyVicinityHref
              ? vicinities
              : communities}
      </PhysicalSearch.Provider>
    </VStack>
  );
}
