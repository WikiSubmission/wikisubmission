import type { ReactNode } from "react";
import { requireTab } from "../../_frame/access";
import { TabMain } from "../../_frame/tab-page";
import { ToolPanel } from "../../_frame/tool-panel";

/** The Communities section: one tool at a time in the panel beside the sidebar. */
export default async function CommunitiesLayout({ children }: { children: ReactNode }) {
  await requireTab("communities");
  return (
    <TabMain>
      <ToolPanel>{children}</ToolPanel>
    </TabMain>
  );
}
