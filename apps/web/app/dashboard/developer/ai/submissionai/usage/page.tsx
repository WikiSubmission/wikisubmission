import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { usageHref } from "../../links";
import { UsageView } from "../usage-view";

export const metadata = pageMeta({
  kind: "page",
  title: "Usage",
  description:
    "How much SubmissionAI is asked: answers, overviews, searches and spend by day, and the accounts that ask most.",
  path: usageHref,
  index: false,
});

export default async function UsagePage() {
  await requireTool("submissionai", usageHref);
  return <UsageView />;
}
