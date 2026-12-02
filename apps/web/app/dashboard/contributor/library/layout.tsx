import type { ReactNode } from "react";
import { requireTab } from "../../_frame/access";
import { EditGate } from "../../_frame/edit-gate";
import { TabMain } from "../../_frame/tab-page";
import { ToolPanel } from "../../_frame/tool-panel";
import { PositionsBoard } from "./positions/board";
import { LibraryRecords } from "./record-frame";
import { ShelvesBoard } from "./shelves/board";

/** The Library section: Works, Shelves and Positions, each record a sheet over its list. */
export default async function LibraryLayout({ children }: { children: ReactNode }) {
  await requireTab("library");
  return (
    <TabMain>
      <ToolPanel>
        {/* Works and shelves by a grant of the Library, positions by a grant of their own. */}
        <EditGate concern="library">
          <LibraryRecords
            shelves={<ShelvesBoard />}
            positions={
              <EditGate concern="library-positions">
                <PositionsBoard />
              </EditGate>
            }
          >
            {children}
          </LibraryRecords>
        </EditGate>
      </ToolPanel>
    </TabMain>
  );
}
