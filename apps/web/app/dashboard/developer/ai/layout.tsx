import type { ReactNode } from "react";
import { requireTab } from "../../_frame/access";
import { TabMain } from "../../_frame/tab-page";
import { ToolPanel } from "../../_frame/tool-panel";

/**
 * The AI section: one tool at a time in the panel beside the sidebar. The gate makes the section
 * not found below its role before any tool's own gate runs.
 */
export default async function AiLayout({ children }: { children: ReactNode }) {
  await requireTab("ai");
  return (
    <TabMain>
      <ToolPanel>{children}</ToolPanel>
    </TabMain>
  );
}
