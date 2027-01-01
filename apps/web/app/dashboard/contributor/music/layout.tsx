import type { ReactNode } from "react";
import { requireTab } from "../../_frame/access";
import { EditGate } from "../../_frame/edit-gate";
import { TabMain } from "../../_frame/tab-page";
import { ToolPanel } from "../../_frame/tool-panel";

/**
 * Music, one flow: its front is where a recording is added, what is not live yet and what is live;
 * a track, an artist and a genre are each a page of their own, one shape for all three
 * (`_frame/flow`, `docs/Features/music.md`). Public at /music.
 */
export default async function MusicLayout({ children }: { children: ReactNode }) {
  await requireTab("music");
  return (
    <TabMain>
      <ToolPanel>
        {/* Editable by a grant of the music; read only otherwise, with the way to ask. */}
        <EditGate concern="music">{children}</EditGate>
      </ToolPanel>
    </TabMain>
  );
}
