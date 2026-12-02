import type { ReactNode } from "react";
import { requireTab } from "../_frame/access";
import { TabMain } from "../_frame/tab-page";
import { ToolPanel } from "../_frame/tool-panel";

/** The Members section: one page at a time in the panel beside the sidebar. */
export default async function MembersSectionLayout({ children }: { children: ReactNode }) {
  await requireTab("members");
  return (
    <TabMain>
      <ToolPanel>{children}</ToolPanel>
    </TabMain>
  );
}
