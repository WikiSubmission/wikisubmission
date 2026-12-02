import { redirect } from "next/navigation";
import { toolsFor } from "../../../../lib/dashboard/tools";
import { requireTab, tabMeta } from "../../_frame/access";

export const metadata = tabMeta(
  "communities",
  "The submitters' communities: each place with its Friday meetup and its contacts, and the groups online.",
);

/** The section opens on its first page, Physical. */
export default async function Communities() {
  const { tab, viewer } = await requireTab("communities");
  redirect(toolsFor(viewer, tab.id)[0]?.href ?? tab.href);
}
