"use client";

import { Segmented, SegmentedItem, VStack } from "@ws/ui";
import type { ReactNode } from "react";
import { toolById } from "../../../../../lib/dashboard/tools";
import { useBaseView } from "../../../_frame/record-sheet";
import { indexingHref, limitsHref, promptsHref, submissionAiViews, usageHref } from "../links";

const VIEWS = [
  { href: toolById("submissionai").href, label: "Shelves" },
  { href: usageHref, label: "Usage" },
  { href: indexingHref, label: "Indexing" },
  { href: promptsHref, label: "Prompts" },
  { href: limitsHref, label: "Limits" },
] as const;

/**
 * SubmissionAI's five views, chosen as Physical chooses its own: a segmented capsule, each view
 * an address. Shelves is what the assistant answers from and how much each shelf counts; Usage
 * how much it is asked, by day and by account; Indexing the hourly runs, the readers and what could not be read; Prompts what the assistant
 * is told; Limits the allowances, the ceilings and the resets. A record's sheet rises over the view it was opened from, which stays chosen beneath.
 */
export function SubmissionAiViews({
  shelves,
  usage,
  indexing,
  prompts,
  limits,
}: {
  shelves: ReactNode;
  usage: ReactNode;
  indexing: ReactNode;
  prompts: ReactNode;
  limits: ReactNode;
}) {
  const view = useBaseView(VIEWS[0].href, submissionAiViews);
  return (
    <VStack spacing="lg">
      <Segmented aria-label="SubmissionAI" size="large" className="self-start">
        {VIEWS.map((v) => (
          <SegmentedItem key={v.href} href={v.href} scroll={false} selected={v.href === view}>
            {v.label}
          </SegmentedItem>
        ))}
      </Segmented>
      {view === usageHref
        ? usage
        : view === indexingHref
          ? indexing
          : view === promptsHref
            ? prompts
            : view === limitsHref
              ? limits
              : shelves}
    </VStack>
  );
}
