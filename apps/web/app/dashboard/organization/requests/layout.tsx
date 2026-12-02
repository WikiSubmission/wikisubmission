import type { ReactNode } from "react";
import { requireTab, requireTool } from "../../_frame/access";
import { RecordSheet } from "../../_frame/record-sheet";
import { RequestsBase } from "./requests-base";

/**
 * Requests and suggestions together, with a suggestion's sheet over the queue.
 */
export default async function RequestsLayout({ children }: { children: ReactNode }) {
  await requireTab("requests");
  const { tool } = await requireTool("requests");
  return (
    <RecordSheet tool={tool} base={<RequestsBase />}>
      {children}
    </RecordSheet>
  );
}
