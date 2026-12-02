import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { promptsHref } from "../../links";

export const metadata = pageMeta({
  kind: "page",
  title: "Prompts",
  description:
    "What SubmissionAI is told for each use: the standing instructions, the chat, the overview and the accounts.",
  path: promptsHref,
  index: false,
});

/** SubmissionAI's Prompts view; its layout draws the view as the base, so the page itself is empty. */
export default async function PromptsPage() {
  await requireTool("submissionai", promptsHref);
  return null;
}
