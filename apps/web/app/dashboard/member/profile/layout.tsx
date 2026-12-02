import type { ReactNode } from "react";
import { requireTab } from "../../_frame/access";
import { TabMain } from "../../_frame/tab-page";
import { ToolPanel } from "../../_frame/tool-panel";

/** The Profile section, everyone's: one tool at a time in the panel beside the sidebar. */
export default async function ProfileLayout({ children }: { children: ReactNode }) {
  await requireTab("profile");
  return (
    <TabMain>
      <ToolPanel>{children}</ToolPanel>
    </TabMain>
  );
}
