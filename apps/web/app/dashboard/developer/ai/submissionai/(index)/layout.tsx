import { atLeast } from "@ws/db";
import type { ReactNode } from "react";
import { requireTool } from "../../../../_frame/access";
import { RecordSheet } from "../../../../_frame/record-sheet";
import { indexingHref } from "../../links";
import { IndexingView } from "../indexing-view";

/** Keep the index in place beneath its sheets without loading it on the other AI pages. */
export default async function IndexLayout({ children }: { children: ReactNode }) {
  const { tool, viewer } = await requireTool("submissionai");
  return (
    <RecordSheet
      tool={tool}
      views={[indexingHref]}
      baseHref={indexingHref}
      base={<IndexingView editable={atLeast(viewer.role, tool.changes ?? tool.minimum)} />}
    >
      {children}
    </RecordSheet>
  );
}
