import { notFound } from "next/navigation";
import { requireViewer } from "../../../lib/auth/server";
import {
  DASHBOARD_GROUPS,
  dashboardGroupsFor,
  groupHref,
  isDashboardGroup,
  OVERVIEW,
} from "../../../lib/dashboard/tools";
import { pageMeta } from "../../../lib/meta/page-meta";
import { OverviewPage } from "../_frame/overview-page";

type Params = { params: Promise<{ group: string }> };

export async function generateMetadata({ params }: Params) {
  const { group } = await params;
  const named = DASHBOARD_GROUPS.find((g) => g.id === group);
  return pageMeta({
    kind: "page",
    title: named ? `${named.title}, ${OVERVIEW.title}` : OVERVIEW.title,
    description: OVERVIEW.description,
    path: isDashboardGroup(group) ? groupHref(group) : OVERVIEW.href,
    index: false,
  });
}

/**
 * One work group's overview: the dashboard's front narrowed to it. A group the viewer opens no
 * section of, or a name that is no group, is not found.
 */
export default async function GroupOverview({ params }: Params) {
  const { group } = await params;
  const viewer = await requireViewer("member");
  if (!isDashboardGroup(group)) notFound();
  if (!dashboardGroupsFor(viewer).some((g) => g.id === group)) notFound();
  return <OverviewPage viewer={viewer} only={group} />;
}
