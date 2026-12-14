import { atLeast } from "@ws/db";
import { notFound } from "next/navigation";
import { pageMeta } from "../../../../../lib/meta/page-meta";
import { requireTool } from "../../../_frame/access";
import { SheetTitle } from "../../../_frame/sheet-frame";
import { NoticeComposer } from "../composer";
import { newNoticeHref } from "../links";

export const metadata = pageMeta({
  kind: "page",
  title: "New alert",
  description:
    "A notice for a group or for people chosen by name, on the site, in the apps or everywhere.",
  path: newNoticeHref(),
  index: false,
});

/** A new notice, in the sheet over the list; for whoever may write one. */
export default async function NewNotice() {
  const { tool, viewer } = await requireTool("notices", newNoticeHref());
  if (!atLeast(viewer.role, tool.changes ?? tool.minimum)) notFound();
  return (
    <>
      <SheetTitle title="New alert" />
      <NoticeComposer done={tool.href} />
    </>
  );
}
