"use client";

import { cn, focusRing, HStack, Text, VStack } from "@ws/ui";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import "./studio-explore.css";

export interface StudioWay {
  id: string;
  /** What finishes the heading: "subject". */
  word: string;
  row: ReactNode;
}

/**
 * The ways into Studio as one section: its heading ends in a word for each way, in the heading's own
 * type, the chosen one bright over its row and the others dimmed. The first is what the page opens on. Every row stays built in the same place, so one
 * leaves as the next one's cards rise in, and the section eases to the height of the one shown.
 */
export function StudioExplore({ ways }: { ways: StudioWay[] }) {
  const [shown, setShown] = useState(ways[0]?.id);
  // The one left. The row the page opens on does not rise; every one chosen after it does.
  const [left, setLeft] = useState<string>();
  const place = (id: string | undefined) => ways.findIndex((way) => way.id === id);
  const rows = useRef<HTMLDivElement>(null);
  // A row chosen starts at its first card, wherever it was left.
  // Works stand taller than names do, so what is beneath makes way at the pace the rows change.
  const stood = useRef(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a choice is what sends the row back
  useLayoutEffect(() => {
    const el = rows.current;
    el?.querySelector(":scope > :not([inert]) .shelf-row")?.scrollTo({ left: 0 });
    // One chosen while the last is still easing: only the height it settles at is measured.
    for (const easing of el?.getAnimations() ?? []) easing.cancel();
    const height = el?.offsetHeight ?? 0;
    if (!el || !stood.current || stood.current === height) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const pace = getComputedStyle(el);
    el.animate([{ height: `${stood.current}px` }, { height: `${height}px` }], {
      duration: Number.parseFloat(pace.getPropertyValue("--duration-settle")) || 0,
      easing: pace.getPropertyValue("--ease-settle").trim() || "ease",
    });
  }, [shown]);
  const only = ways.length === 1 ? ways[0] : undefined;
  return (
    <VStack as="section" spacing="md" aria-labelledby="studio-explore">
      {/* The words wrap together: a phone has them on a line of their own, never one of them. */}
      <HStack spacing="sm" alignment="baseline" wrap className="gap-y-0">
        <Text as="h2" font="title" id="studio-explore">
          {only ? `Explore by ${only.word}` : "Explore by"}
        </Text>
        {only ? null : (
          <HStack spacing="md" alignment="baseline">
            {ways.map((way) => (
              <Text
                key={way.id}
                as="button"
                type="button"
                font="title"
                color={way.id === shown ? "primary" : "tertiary"}
                aria-pressed={way.id === shown}
                data-toward={
                  place(way.id === shown ? left : shown) < place(way.id) ? "start" : "end"
                }
                onClick={() => {
                  if (way.id === shown) return;
                  stood.current = rows.current?.offsetHeight ?? 0;
                  setLeft(shown);
                  setShown(way.id);
                }}
                className={cn(
                  "studio-way rounded-control transition-colors duration-settle motion-reduce:transition-none",
                  focusRing,
                )}
              >
                {way.word}
              </Text>
            ))}
          </HStack>
        )}
      </HStack>
      <div ref={rows} className="studio-ways">
        {ways.map((way) => {
          const on = way.id === shown;
          return (
            <div
              key={way.id}
              inert={!on}
              data-off={on ? undefined : ""}
              className={on && left ? "shelf-arrive" : undefined}
            >
              {way.row}
            </div>
          );
        })}
      </div>
    </VStack>
  );
}
