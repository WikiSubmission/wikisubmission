"use client";

import { EmptyState, TextButton } from "@ws/ui";
import { useRouter } from "next/navigation";
import { type ReactNode, useTransition } from "react";
import { TRY_AGAIN } from "../../../../content/errors";

/**
 * What a view says when the server could not read what it shows: the sentence, then Try again,
 * which asks the server to draw the page once more. The control waits while that read is on its
 * way.
 */
export function ReadFailed({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <EmptyState>
      {children}{" "}
      <TextButton disabled={pending} onClick={() => start(() => router.refresh())}>
        {TRY_AGAIN}
      </TextButton>
    </EmptyState>
  );
}
