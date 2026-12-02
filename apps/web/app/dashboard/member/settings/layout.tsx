import type { ReactNode } from "react";
import { requireTab } from "../../_frame/access";
import { TabMain } from "../../_frame/tab-page";
import { ToolPanel } from "../../_frame/tool-panel";

/** Your settings, everyone's: their own section at the end of Member, one tool in the panel. */
export default async function SettingsLayout({ children }: { children: ReactNode }) {
  await requireTab("member-settings");
  return (
    <TabMain>
      <ToolPanel>{children}</ToolPanel>
    </TabMain>
  );
}
