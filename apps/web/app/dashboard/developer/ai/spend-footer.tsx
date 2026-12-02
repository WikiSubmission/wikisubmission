"use client";

import { Text, TextButton } from "@ws/ui";
import { useState, useTransition } from "react";
import { agoWords } from "../../_frame/when";

/**
 * The line beneath a provider's table: when the bill was last read, and Refresh, which asks for
 * it again now. Where the provider is rate limiting the organization the line names the wait
 * instead, and within a minute of a read it says nothing more, since there is nothing to ask
 * yet. A read that was refused says so beside the control, with Refresh standing to try again.
 */
export function SpendFooter({
  at,
  stale,
  refresh,
  why,
}: {
  /** When the figures were read, ISO. */
  at: string;
  /** The read is an older one, kept because the provider refused the last. */
  stale: boolean;
  /** Asks for the bill again; absent where it cannot be asked for now. */
  refresh: (() => Promise<string | null>) | null;
  /** Why it cannot be asked for now, where there is something to say. */
  why: string | null;
}) {
  const [pending, start] = useTransition();
  const [said, setSaid] = useState<string | null>(null);
  const attempt = () =>
    start(async () => {
      setSaid((await refresh?.()) ?? null);
    });
  return (
    <Text as="span" font="caption" color="tertiary">
      Last updated {agoWords(at)}
      {stale ? ", an older read kept since the last was refused" : ""}.{" "}
      {refresh ? (
        <TextButton font="caption" onClick={attempt} disabled={pending}>
          {pending ? "Refreshing" : "Refresh"}
        </TextButton>
      ) : (
        why
      )}
      {said && !pending ? ` ${said}` : ""}
    </Text>
  );
}
