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
 * leaves as the next one's cards rise in and nothing beneath moves.
 */
export function StudioExplore({ ways }: { ways: StudioWay[] }) {
  const [shown, setShown] = useState(ways[0]?.id);
  // The row the page opens on does not rise; every one chosen after it does.
  const [chosen, setChosen] = useState(false);
  const rows = useRef<HTMLDivElement>(null);
  // A row chosen starts at its first card, wherever it was left.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a choice is what sends the row back
  useLayoutEffect(() => {
    rows.current?.querySelector(":scope > :not([inert]) .shelf-row")?.scrollTo({ left: 0 });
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
                onClick={() => {
                  if (way.id === shown) return;
                  setShown(way.id);
                  setChosen(true);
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
              className={on && chosen ? "shelf-arrive" : undefined}
            >
              {way.row}
            </div>
          );
        })}
      </div>
    </VStack>
  );
}
