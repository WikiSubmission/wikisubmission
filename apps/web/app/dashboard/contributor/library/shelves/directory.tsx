"use client";

import { Segmented, SegmentedItem, VStack } from "@ws/ui";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { toolById } from "../../../../../lib/dashboard/tools";
import { count } from "../../../../../lib/format";
import { TrailAside } from "../../../_frame/tool-panel";

const views = { sections: "Sections", topics: "Topics", authors: "Authors" };

/** A record opened directly also has its own directory behind it. */
export function Directory({
  lists,
}: {
  lists: Record<keyof typeof views, { total: number; add: ReactNode; body: ReactNode }>;
}) {
  const base = toolById("library-shelves").href;
  const path = usePathname();
  const query = useSearchParams();
  const selected = path === base ? query.get("view") : path.slice(base.length + 1).split("/")[0];
  const view = selected === "topics" || selected === "authors" ? selected : "sections";
  return (
    <VStack spacing="lg">
      <TrailAside>{lists[view].add}</TrailAside>
      <Segmented aria-label="Organize the Library" className="self-start">
        {(Object.keys(views) as (keyof typeof views)[]).map((key) => (
          <SegmentedItem
            key={key}
            href={key === "sections" ? base : `${base}?view=${key}`}
            scroll={false}
            selected={view === key}
            count={count(lists[key].total)}
          >
            {views[key]}
          </SegmentedItem>
        ))}
      </Segmented>
      {lists[view].body}
    </VStack>
  );
}
