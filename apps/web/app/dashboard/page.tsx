import { redirect } from "next/navigation";
import { requireViewer } from "../../lib/auth/server";
import { hasWork, tabById } from "../../lib/dashboard/tools";
import { overviewMeta } from "./_frame/access";
import { OverviewPage } from "./_frame/overview-page";

export const metadata = overviewMeta;

/**
 * The dashboard's door. A role with work lands on the Overview, every group at once
 * (`OverviewPage`); a member, with only an account to list, goes to Profile.
 */
export default async function Dashboard() {
  const viewer = await requireViewer("member");
  if (!hasWork(viewer)) redirect(tabById("profile").href);
  return <OverviewPage viewer={viewer} />;
}
