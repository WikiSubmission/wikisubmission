import { atLeast } from "@ws/db";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { shelvesHref } from "../../links";
import { ShelvesView } from "../shelves-view";

export const metadata = pageMeta({
  kind: "page",
  title: "Shelves",
  description:
    "Choose which library shelves SubmissionAI can use and how much each counts in answers.",
  path: shelvesHref,
  index: false,
});

export default async function ShelvesPage() {
  const { tool, viewer } = await requireTool("submissionai", shelvesHref);
  return <ShelvesView editable={atLeast(viewer.role, tool.changes ?? tool.minimum)} />;
}
