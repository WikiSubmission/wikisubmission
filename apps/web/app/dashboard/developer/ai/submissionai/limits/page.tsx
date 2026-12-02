import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { limitsHref } from "../../links";

export const metadata = pageMeta({
  kind: "page",
  title: "Limits",
  description:
    "SubmissionAI's allowances for guests and members, its service ceilings, and the resets of a day's allowances.",
  path: limitsHref,
  index: false,
});

/** SubmissionAI's Limits view; its layout draws the view as the base, so the page itself is empty. */
export default async function LimitsPage() {
  await requireTool("submissionai", limitsHref);
  return null;
}
