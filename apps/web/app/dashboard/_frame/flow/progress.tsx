"use client";

import { Card, clock, HStack, type Stage, Stages, Text, ThinkingStar, VStack } from "@ws/ui";
import { type ReactNode, useEffect, useState } from "react";

/**
 * Something of the page being made: what is being done now, for how long, and its steps. `children`
 * draw the thing as it takes shape, and `act` stops what has not begun.
 */
export function FlowProgress({
  title,
  note,
  since,
  stages,
  act,
  children,
}: {
  /** What is being done now: "Writing the music". */
  title: string;
  /** What it is being made with, or why it waits. */
  note?: ReactNode;
  /** When the work began; null while it waits. */
  since: string | null;
  stages: readonly Stage[];
  act?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Card>
      <VStack spacing="md">
        <HStack spacing="md" alignment="center">
          {since ? <ThinkingStar size="large" announce={false} /> : null}
          <VStack spacing="xs" className="min-w-0 flex-1">
            <Text font="heading" role="status">
              {title}
            </Text>
            {note ? (
              <Text font="subhead" color="tertiary" className="text-pretty">
                {note}
              </Text>
            ) : null}
          </VStack>
          {since ? <Elapsed since={since} /> : null}
          {act}
        </HStack>
        {children}
        <Stages label={title} stages={stages} />
      </VStack>
    </Card>
  );
}

/** How long it has been, counted on the reader's own clock once the page is up. */
function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <Text as="span" font="subhead" color="tertiary" className="shrink-0 tabular-nums">
      {now === null ? "" : clock(Math.max(0, Math.floor((now - Date.parse(since)) / 1000)))}
    </Text>
  );
}
