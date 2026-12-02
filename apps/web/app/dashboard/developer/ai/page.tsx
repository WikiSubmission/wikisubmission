import { redirect } from "next/navigation";
import { toolsFor } from "../../../../lib/dashboard/tools";
import { requireTab, tabMeta } from "../../_frame/access";

export const metadata = tabMeta(
  "ai",
  "SubmissionAI and the AI providers: what the assistant reads and answers, its limits, and what Claude and OpenAI cost.",
);

/** The section opens on its first page, SubmissionAI. */
export default async function Ai() {
  const { tab, viewer } = await requireTab("ai");
  redirect(toolsFor(viewer, tab.id)[0]?.href ?? tab.href);
}
