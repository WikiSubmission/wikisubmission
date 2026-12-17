import { requireTool, toolMeta } from "../../../_frame/access";
import { UsageView } from "./usage-view";

export const metadata = toolMeta("submissionai");

export default async function SubmissionAiPage() {
  await requireTool("submissionai");
  return <UsageView />;
}
