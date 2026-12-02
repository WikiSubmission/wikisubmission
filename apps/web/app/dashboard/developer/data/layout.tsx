import type { ReactNode } from "react";
import { requireTab } from "../../_frame/access";
import { TabMain } from "../../_frame/tab-page";
import { ToolPanel } from "../../_frame/tool-panel";
import { DataRecords } from "./data-records";

/**
 * The Data section: what the site stores, a dataset a tool, each record a sheet over its table.
 * The Quran is the first; another dataset is a tool beside it.
 */
export default async function DataLayout({ children }: { children: ReactNode }) {
  await requireTab("data");
  return (
    <TabMain>
      <ToolPanel>
        <DataRecords>{children}</DataRecords>
      </ToolPanel>
    </TabMain>
  );
}
