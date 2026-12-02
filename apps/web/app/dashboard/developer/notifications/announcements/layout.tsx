import { atLeast } from "@ws/db";
import type { ReactNode } from "react";
import { requireTool } from "../../../_frame/access";
import { RecordSheet } from "../../../_frame/record-sheet";
import { AnnouncementList } from "./announcement-list";

/**
 * Announcements: the list as the base, and a new one written in the sheet that rises over it
 * (`new`), wide enough for the table its people are chosen from.
 */
export default async function AnnouncementsLayout({ children }: { children: ReactNode }) {
  const { tool, viewer } = await requireTool("notification-announcements");
  const editable = atLeast(viewer.role, tool.changes ?? tool.minimum);
  return (
    <RecordSheet tool={tool} base={<AnnouncementList editable={editable} />}>
      {children}
    </RecordSheet>
  );
}
