"use client";

import { Button, ButtonLink, HStack, Text, VStack } from "@ws/ui";
import { useEffect } from "react";
import { FAILED_TITLE, RETRY_LINE, TRY_AGAIN } from "../../content/errors";
import { TabMain } from "./_frame/tab-page";

/**
 * When a section or a tool fails, most often a read the database refused. It renders in the
 * section's place beside the sidebar, so another section can still be opened. Try again is `retry`, which reads the segment from the
 * server again; `reset` only redraws what already failed.
 */
export default function DashboardError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <TabMain>
      <VStack alignment="center" spacing="md" className="py-section-md text-center">
        <VStack alignment="center" spacing="xs">
          <Text as="h1" font="heading">
            {FAILED_TITLE}
          </Text>
          <Text>{RETRY_LINE}</Text>
        </VStack>
        <HStack wrap className="justify-center">
          <Button onClick={retry}>{TRY_AGAIN}</Button>
          <ButtonLink href="/dashboard" variant="glass">
            Dashboard
          </ButtonLink>
        </HStack>
        {error.digest ? <Text font="caption">Reference {error.digest}</Text> : null}
      </VStack>
    </TabMain>
  );
}
