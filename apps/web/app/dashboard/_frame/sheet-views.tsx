"use client";

import { Segmented, SegmentedItem, Text, VStack } from "@ws/ui";
import { type ReactNode, useEffect, useState } from "react";

/** One view of a record: its name, how much it holds where that is a count, and its content. */
export interface SheetView {
  id: string;
  label: string;
  /** How many things the view holds, after its name, as a list's view carries its count. */
  count?: string | undefined;
  content: ReactNode;
}

/**
 * A record's parts as views of one sheet, chosen by a capsule at its head, so a long record is
 * not one scroll with its last part a screen away: the view chosen is drawn and the rest wait.
 * The choice is kept in the address after the hash, so a link can open a record on one of its
 * views and going back and forward keeps the place; with none named it opens on the first.
 */
export function SheetViews({ label, views }: { label: string; views: SheetView[] }) {
  const [chosen, setChosen] = useState(views[0]?.id ?? "");
  useEffect(() => {
    const read = () => {
      const named = window.location.hash.slice(1);
      if (views.some((view) => view.id === named)) setChosen(named);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [views]);
  const choose = (id: string) => {
    setChosen(id);
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${window.location.search}#${id}`,
    );
  };
  const view = views.find((v) => v.id === chosen) ?? views[0];
  return (
    <VStack spacing="lg">
      <Segmented aria-label={label} className="self-start">
        {views.map((v) => (
          <SegmentedItem
            key={v.id}
            as="button"
            selected={v.id === view?.id}
            onClick={() => choose(v.id)}
          >
            {v.label}
            {v.count ? (
              <Text as="span" font="label-sm" color="secondary" className="ms-xs tabular-nums">
                {v.count}
              </Text>
            ) : null}
          </SegmentedItem>
        ))}
      </Segmented>
      {view?.content}
    </VStack>
  );
}
