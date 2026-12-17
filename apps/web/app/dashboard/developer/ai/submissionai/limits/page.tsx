import { atLeast } from "@ws/db";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { limitsHref } from "../../links";
import { LimitsView } from "../limits-view";

export const metadata = pageMeta({
  kind: "page",
  title: "Limits",
  description:
    "SubmissionAI's allowances for guests and members, its service ceilings, and the resets of a day's allowances.",
  path: limitsHref,
  index: false,
});

export default async function LimitsPage() {
  const { tool, viewer } = await requireTool("submissionai", limitsHref);
  return <LimitsView editable={atLeast(viewer.role, tool.changes ?? tool.minimum)} />;
}
