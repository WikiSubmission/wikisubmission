import { redirect } from "next/navigation";
import { toolsFor } from "../../../lib/dashboard/tools";
import { requireTab, tabMeta } from "../_frame/access";

export const metadata = tabMeta(
  "members",
  "The people of WikiSubmission: every account, what people have asked to edit, and the team.",
);

/** The section opens on the first page the viewer's role opens: Accounts, or Team below it. */
export default async function MembersSection() {
  const { tab, viewer } = await requireTab("members");
  redirect(toolsFor(viewer, tab.id)[0]?.href ?? tab.href);
}
