import type { ReactNode } from "react";
import { requireTab } from "../../_frame/access";
import { TabMain } from "../../_frame/tab-page";
import { ToolPanel } from "../../_frame/tool-panel";
import { NotificationMemberSheet } from "./member-sheet";

/**
 * The Notifications section: one tool at a time in the panel beside the sidebar. The gate makes
 * the section not found below its role before any tool's own gate runs.
 */
export default async function NotificationsLayout({
  children,
  member,
}: {
  children: ReactNode;
  member: ReactNode;
}) {
  await requireTab("notifications");
  return (
    <TabMain>
      <ToolPanel>
        <NotificationMemberSheet member={member}>{children}</NotificationMemberSheet>
      </ToolPanel>
    </TabMain>
  );
}
