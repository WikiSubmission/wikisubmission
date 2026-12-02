"use client";

import type { AiAllowance } from "@ws/db/contract";
import { type Color, Grid, Meter, Text, ToneBanner, VStack } from "@ws/ui";
import { useEffect, useState } from "react";
import { allowanceReset } from "../lib/ai/allowance-reset";
import { browserAuth } from "../lib/auth/client";

/**
 * What SubmissionAI allows the signed-in account today (`my_ai_allowance`), read again every 30
 * seconds while the page is in view and on returning to it, and at once when `again` changes (a
 * chat's answer landing). From `initial` where the server read it, else read as it mounts. Off
 * (`on` false, a guest) it reads nothing and holds null.
 */
export function useAiAllowance({
  initial,
  on = true,
  again,
}: {
  initial?: AiAllowance | null;
  on?: boolean;
  again?: unknown;
} = {}) {
  const [allowance, setAllowance] = useState<AiAllowance | null>(initial ?? null);
  useEffect(() => {
    if (!on) return setAllowance(null);
    if (initial !== undefined) setAllowance(initial);
    let open = true;
    const refresh = async () => {
      try {
        const { data, error } = await browserAuth().rpc("my_ai_allowance");
        if (open) setAllowance(error || !data ? null : (data as unknown as AiAllowance));
      } catch {
        if (open) setAllowance(null);
      }
    };
    if (initial === undefined || again !== undefined) void refresh();
    const visible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = setInterval(visible, 30_000);
    window.addEventListener("focus", visible);
    document.addEventListener("visibilitychange", visible);
    return () => {
      open = false;
      clearInterval(timer);
      window.removeEventListener("focus", visible);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [initial, on, again]);
  return allowance;
}

/** The day's messages left, of the whole. */
const messagesLeft = (a: AiAllowance) => Math.max(0, a.messages - a.messagesUsed);

/**
 * How near the day's limit is, as the app's usage gauge tints it (`AllowanceStore.Level`): the
 * success ink with half or more left, the warning ink past half, the danger ink under a fifth.
 */
export function allowanceTone(a: AiAllowance): Extract<Color, "success" | "warning" | "danger"> {
  const left = messagesLeft(a);
  const share = a.messages > 0 ? left / a.messages : 0;
  return left === 0 || share < 0.2 ? "danger" : share < 0.5 ? "warning" : "success";
}

/**
 * The overview, the allowance page and the chat's Usage share a readout that refreshes while it
 * is open. Without `initial` it reads the allowance as it mounts.
 */
export function AllowanceSummary({ initial }: { initial?: AiAllowance | null }) {
  const allowance = useAiAllowance(initial === undefined ? {} : { initial });
  const [reset, setReset] = useState("midnight UTC");
  const resetsAt = allowance?.resetsAt;
  useEffect(() => {
    if (!resetsAt) return;
    const update = () => setReset(allowanceReset(resetsAt, Date.now()));
    update();
    const timer = setInterval(update, 10_000);
    return () => clearInterval(timer);
  }, [resetsAt]);
  if (!allowance) return <Text font="subhead">Allowance unavailable. Try refreshing.</Text>;
  return <AllowanceReadout allowance={allowance} reset={reset} />;
}

function AllowanceReadout({ allowance, reset }: { allowance: AiAllowance; reset: string }) {
  const messages = messagesLeft(allowance);
  const deeper = Math.min(messages, Math.max(0, allowance.deeper - allowance.deeperUsed));
  return (
    <VStack spacing="sm">
      <Grid cols={2} base={2} spacing="sm">
        {(
          [
            { name: "Messages left", value: messages, max: allowance.messages, tone: "indigo" },
            { name: "Deeper answers left", value: deeper, max: allowance.deeper, tone: "plum" },
          ] as const
        ).map(({ name, value, max, tone }) => (
          <ToneBanner key={name} tone={tone} label={`of ${max} today`}>
            <Text as="span" font="numeral" className="tabular-nums">
              {value}
            </Text>
            <Text as="span" font="subhead">
              {name}
            </Text>
            <Meter label={name} value={value} max={max} />
          </ToneBanner>
        ))}
      </Grid>
      <Text font="caption">
        Resets <time dateTime={allowance.resetsAt}>{reset}</time>
      </Text>
    </VStack>
  );
}
