import { atLeast } from "@ws/db";
import { BrandGlyph } from "@ws/ui";
import type { ReactNode } from "react";
import { requireTab, requireTool } from "../../_frame/access";
import { AddRecord } from "../../_frame/add-record";
import { RecordSheet } from "../../_frame/record-sheet";
import { TabMain } from "../../_frame/tab-page";
import { ToolPanel } from "../../_frame/tool-panel";
import { addEdition } from "./actions";
import { EditionTable } from "./edition-table";
import { LIVE_PLATFORMS, PLATFORM_BRAND, PLATFORMS } from "./fields";

/**
 * What's New, a section whose one tool is the section itself: the editions as the base, one
 * edition's sheet over them. An admin begins one from Add edition by its version and its app, from the empty
 * state before the first and at the trail's trailing end once there are some; it is a draft until
 * its sheet publishes it.
 */
export default async function WhatsNewLayout({ children }: { children: ReactNode }) {
  await requireTab("whats-new");
  const { tool, viewer } = await requireTool("whats-new");
  const editable = atLeast(viewer.role, tool.changes ?? tool.minimum);
  const add = (
    <AddRecord
      label="Add edition"
      field="Version"
      placeholder="4.5"
      primary
      choice={{
        label: "App",
        initial: LIVE_PLATFORMS[0],
        options: LIVE_PLATFORMS.map((p) => ({
          value: p,
          label: PLATFORMS[p],
          leading: <BrandGlyph brand={PLATFORM_BRAND[p]} size="text" />,
        })),
      }}
      add={addEdition}
    />
  );
  return (
    <TabMain>
      <ToolPanel>
        <RecordSheet tool={tool} base={<EditionTable add={editable ? add : null} />}>
          {children}
        </RecordSheet>
      </ToolPanel>
    </TabMain>
  );
}
