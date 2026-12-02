import { atLeast } from "@ws/db";
import { ButtonLink, PlusGlyph } from "@ws/ui";
import type { ReactNode } from "react";
import { requireTab, requireTool } from "../../_frame/access";
import { RecordSheet } from "../../_frame/record-sheet";
import { TabMain } from "../../_frame/tab-page";
import { ToolPanel, TrailAside } from "../../_frame/tool-panel";
import { newNoticeHref } from "./links";
import { NoticeTable } from "./notice-table";

/**
 * Notices, a section whose one tool is the section itself: the notices as the base, one notice's
 * sheet over them. An admin writes one from + Notice at the trail's trailing end, in the composer's
 * steps in the sheet over the list.
 */
export default async function NoticesLayout({ children }: { children: ReactNode }) {
  await requireTab("notices");
  const { tool, viewer } = await requireTool("notices");
  const editable = atLeast(viewer.role, tool.changes ?? tool.minimum);
  const add = (
    <ButtonLink variant="primary" href={newNoticeHref()}>
      <PlusGlyph aria-hidden />
      Alert
    </ButtonLink>
  );
  return (
    <TabMain>
      <ToolPanel>
        {editable ? <TrailAside>{add}</TrailAside> : null}
        <RecordSheet tool={tool} base={<NoticeTable add={editable ? add : null} />}>
          {children}
        </RecordSheet>
      </ToolPanel>
    </TabMain>
  );
}
