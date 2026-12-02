import type { ReactNode } from "react";
import { requireTab } from "../../_frame/access";
import { TabMain } from "../../_frame/tab-page";
import { ToolPanel } from "../../_frame/tool-panel";

/** Your notifications, everyone's: their own section after Profile, one tool in the panel. */
export default async function NotificationsLayout({ children }: { children: ReactNode }) {
  await requireTab("member-notifications");
  return (
    <TabMain>
      <ToolPanel>{children}</ToolPanel>
    </TabMain>
  );
}
