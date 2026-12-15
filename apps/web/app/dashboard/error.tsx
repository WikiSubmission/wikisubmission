"use client";

import { Button, ButtonLink, HStack, Text, VStack } from "@ws/ui";
import { FAILED_TITLE, RETRY_LINE, TRY_AGAIN } from "../../content/errors";
import { usePageRetry } from "../../lib/use-page-retry";
import { TabMain } from "./_frame/tab-page";

/**
 * Keep the sidebar in place so another section can still be opened.
 */
export default function DashboardError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const tryAgain = usePageRetry(error, retry);
  if (!tryAgain) return null;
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
          <Button onClick={tryAgain}>{TRY_AGAIN}</Button>
          <ButtonLink href="/dashboard" variant="glass">
            Dashboard
          </ButtonLink>
        </HStack>
        {error.digest ? <Text font="caption">Reference {error.digest}</Text> : null}
      </VStack>
    </TabMain>
  );
}
