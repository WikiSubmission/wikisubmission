import { VStack } from "@ws/ui";
import { Fragment, type ReactNode } from "react";
import { requireTab, requireTool } from "../../_frame/access";
import { Poll } from "../../_frame/poll";
import { RecordSheet } from "../../_frame/record-sheet";
import { TabMain } from "../../_frame/tab-page";
import { ToolPanel } from "../../_frame/tool-panel";
import { writerPanel } from "./writer-panel";
import { WRITERS } from "./writers";

/**
 * Writers, a section whose one tool is the section itself: each writer's settings and spending,
 * what it writes from yesterday to the window's end, and its latest jobs, as the base; one
 * target's sheet over them (for the Daily reading, a day). The page reads again every few seconds while a job
 * is queued or running.
 */
export default async function WritersLayout({ children }: { children: ReactNode }) {
  await requireTab("writers");
  const { tool } = await requireTool("writers");
  const writers = await Promise.all(WRITERS.map((w) => writerPanel(w)));
  return (
    <TabMain>
      <ToolPanel>
        <RecordSheet
          tool={tool}
          base={
            <VStack spacing="lg">
              {writers.map((w, i) => (
                <Fragment key={WRITERS[i]?.id}>{w.panel}</Fragment>
              ))}
              <Poll live={writers.some((w) => w.live)} />
            </VStack>
          }
        >
          {children}
        </RecordSheet>
      </ToolPanel>
    </TabMain>
  );
}
