"use client";

import { RefreshButton, Text } from "@ws/ui";
import { useState, useTransition } from "react";
import { Failure } from "../../../../components/failure";
import { agoWords } from "../../_frame/when";

/**
 * The line beneath a provider's table: when the bill was last read, and the refresh glyph inside
 * it, which asks for it again now where the provider allows it. A read that was refused says why
 * in a toast; one that went through redraws the page, and the line with it.
 */
export function SpendFooter({
  at,
  refresh,
}: {
  /** When the figures were read, ISO. */
  at: string;
  /** Asks for the bill again; absent where it cannot be asked for now. */
  refresh: (() => Promise<string | null>) | null;
}) {
  const [pending, start] = useTransition();
  const [why, setWhy] = useState("");
  const attempt = () => {
    if (pending || !refresh) return;
    start(async () => {
      setWhy("");
      setWhy((await refresh().catch(() => "The bill was not read.")) ?? "");
    });
  };
  return (
    <Text as="span" font="caption" color="tertiary">
      Last updated {agoWords(at)}.
      {refresh ? (
        <>
          {" "}
          <RefreshButton onRefresh={attempt} />
        </>
      ) : null}
      <Failure why={why} />
    </Text>
  );
}
