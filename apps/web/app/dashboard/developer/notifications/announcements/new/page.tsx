import { atLeast } from "@ws/db";
import { notFound } from "next/navigation";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { SheetTitle } from "../../../../_frame/sheet-frame";
import { newAnnouncementHref } from "../../links";
import { Composer } from "../composer";

export const metadata = pageMeta({
  kind: "page",
  title: "New announcement",
  description:
    "An announcement for a group or for people chosen by name, by notification and email.",
  path: newAnnouncementHref(),
  index: false,
});

/** A new announcement, in the sheet over the list; for whoever may publish one. */
export default async function NewAnnouncement() {
  const { tool, viewer } = await requireTool("notification-announcements", newAnnouncementHref());
  if (!atLeast(viewer.role, tool.changes ?? tool.minimum)) notFound();
  return (
    <>
      <SheetTitle title="New announcement" />
      <Composer done={tool.href} viewer={viewer.id} />
    </>
  );
}
