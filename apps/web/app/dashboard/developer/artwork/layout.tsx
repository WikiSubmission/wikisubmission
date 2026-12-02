import type { ReactNode } from "react";
import { requireTab } from "../../_frame/access";
import { TabMain } from "../../_frame/tab-page";
import { ToolPanel } from "../../_frame/tool-panel";

/** Artwork is its own developer section: one studio, separate from AI operations. */
export default async function ArtworkLayout({ children }: { children: ReactNode }) {
  await requireTab("artwork");
  return (
    <TabMain>
      <ToolPanel>{children}</ToolPanel>
    </TabMain>
  );
}
