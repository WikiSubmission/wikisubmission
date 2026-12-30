import { atLeast } from "@ws/db";
import { notFound } from "next/navigation";
import { addressed } from "../../../../../../lib/dashboard/codes";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { SheetTitle } from "../../../../_frame/sheet-frame";
import { NoticeComposer } from "../../composer";
import { editNoticeHref, noticeHref } from "../../links";
import { noticeById } from "../../reads";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  return pageMeta({
    kind: "page",
    title: "Edit alert",
    description: "A notice rewritten in the steps it was written in, under its own id.",
    path: editNoticeHref({ code: (await params).id }),
    index: false,
  });
}

/**
 * A notice rewritten in the composer's steps, filled in as it stands, within its sheet; back
 * returns to it. Its id is kept, so readers who closed or saw it keep it closed or seen.
 */
export default async function EditNotice({ params }: Params) {
  const asked = (await params).id;
  const { tool, viewer } = await requireTool("notices", editNoticeHref({ code: asked }));
  const id = await addressed("notices", asked);
  if (!atLeast(viewer.role, tool.changes ?? tool.minimum)) notFound();
  const n = await noticeById(id);
  if (!n) notFound();
  return (
    <>
      <SheetTitle title="Edit" back={{ label: n.title, href: noticeHref(n) }} />
      <NoticeComposer notice={n} done={noticeHref(n)} />
    </>
  );
}
