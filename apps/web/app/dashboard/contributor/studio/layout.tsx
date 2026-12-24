import type { ReactNode } from "react";
import { requireTab } from "../../_frame/access";
import { EditGate } from "../../_frame/edit-gate";
import { TabMain } from "../../_frame/tab-page";
import { ToolPanel } from "../../_frame/tool-panel";

export default async function StudioLayout({ children }: { children: ReactNode }) {
  await requireTab("studio");
  return (
    <TabMain>
      <ToolPanel>
        <EditGate concern="studio">{children}</EditGate>
      </ToolPanel>
    </TabMain>
  );
}
