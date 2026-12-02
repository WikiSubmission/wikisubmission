import { redirect } from "next/navigation";
import { toolsFor } from "../../../../lib/dashboard/tools";
import { requireTab, tabMeta } from "../../_frame/access";

export const metadata = tabMeta(
  "notifications",
  "What the site sends by push and by email: how sending stands, announcements, the automatic messages, and the devices that take them.",
);

/** The section opens on its first page, Activity. */
export default async function PushAndMails() {
  const { tab, viewer } = await requireTab("notifications");
  redirect(toolsFor(viewer, tab.id)[0]?.href ?? tab.href);
}
