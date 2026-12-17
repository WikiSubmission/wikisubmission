import { atLeast } from "@ws/db";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { promptsHref } from "../../links";
import { PromptsView } from "../prompts-view";

export const metadata = pageMeta({
  kind: "page",
  title: "Prompts",
  description:
    "What SubmissionAI is told for each use: the standing instructions, the chat, the overview and the accounts.",
  path: promptsHref,
  index: false,
});

export default async function PromptsPage() {
  const { tool, viewer } = await requireTool("submissionai", promptsHref);
  return <PromptsView editable={atLeast(viewer.role, tool.changes ?? tool.minimum)} />;
}
