import type { ReactNode } from "react";
import { requireTool } from "../../../_frame/access";
import { SubmissionAiViews } from "./views";

export default async function SubmissionAiLayout({ children }: { children: ReactNode }) {
  await requireTool("submissionai");
  return <SubmissionAiViews>{children}</SubmissionAiViews>;
}
