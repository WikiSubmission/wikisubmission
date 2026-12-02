import { atLeast } from "@ws/db";
import type { ReactNode } from "react";
import { requireTool } from "../../../_frame/access";
import { RecordSheet } from "../../../_frame/record-sheet";
import { submissionAiViews } from "../links";
import { IndexingView } from "./indexing-view";
import { LimitsView } from "./limits-view";
import { PromptsView } from "./prompts-view";
import { ShelvesView } from "./shelves-view";
import { UsageView } from "./usage-view";
import { SubmissionAiViews } from "./views";

/**
 * SubmissionAI: five views as the base (Shelves, Usage, Indexing, Prompts, Limits), a reader, a document
 * or a run in the sheet over them. The shelves', prompts' and limits' controls save for an admin
 * and show closed to a developer; the allowance resets are a developer's own.
 */
export default async function SubmissionAiLayout({ children }: { children: ReactNode }) {
  const { tool, viewer } = await requireTool("submissionai");
  const editable = atLeast(viewer.role, tool.changes ?? tool.minimum);
  return (
    <RecordSheet
      tool={tool}
      views={submissionAiViews}
      base={
        <SubmissionAiViews
          shelves={<ShelvesView editable={editable} />}
          usage={<UsageView />}
          indexing={<IndexingView editable={editable} />}
          prompts={<PromptsView editable={editable} />}
          limits={<LimitsView editable={editable} />}
        />
      }
    >
      {children}
    </RecordSheet>
  );
}
