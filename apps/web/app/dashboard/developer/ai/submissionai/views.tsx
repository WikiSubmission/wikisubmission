"use client";

import { Segmented, SegmentedItem, VStack } from "@ws/ui";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { toolById } from "../../../../../lib/dashboard/tools";
import { indexingHref, limitsHref, promptsHref, shelvesHref, usageHref } from "../links";

const VIEWS = [
  { href: toolById("submissionai").href, label: "Usage" },
  { href: shelvesHref, label: "Shelves" },
  { href: indexingHref, label: "Indexing" },
  { href: promptsHref, label: "Prompts" },
  { href: limitsHref, label: "Limits" },
] as const;

/** Each page loads its own data. Sources, documents and runs belong to Indexing. */
export function SubmissionAiViews({ children }: { children: ReactNode }) {
  const path = usePathname();
  const view =
    path === usageHref ? VIEWS[0].href : (VIEWS.find((v) => v.href === path)?.href ?? indexingHref);
  return (
    <VStack spacing="lg">
      <Segmented aria-label="SubmissionAI" className="self-start">
        {VIEWS.map((v) => (
          <SegmentedItem key={v.href} href={v.href} scroll={false} selected={v.href === view}>
            {v.label}
          </SegmentedItem>
        ))}
      </Segmented>
      {children}
    </VStack>
  );
}
