import { pageMeta } from "../../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../../_frame/access";
import { indexingHref } from "../../../links";

export const metadata = pageMeta({
  kind: "page",
  title: "Indexing",
  description:
    "SubmissionAI's indexer: its hourly runs, the readers it reads with, and what it could not read.",
  path: indexingHref,
  index: false,
});

/** SubmissionAI's Indexing view; its layout draws the view as the base, so the page itself is empty. */
export default async function IndexingPage() {
  await requireTool("submissionai", indexingHref);
  return null;
}
