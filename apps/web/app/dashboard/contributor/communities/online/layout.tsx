import type { ReactNode } from "react";
import { requireTool } from "../../../_frame/access";
import { EditGate } from "../../../_frame/edit-gate";
import { RecordSheet } from "../../../_frame/record-sheet";
import { OnlineTable } from "./online-table";

/** Online: the groups as the base, one group's sheet over them. */
export default async function OnlineLayout({ children }: { children: ReactNode }) {
  const { tool } = await requireTool("online");
  return (
    <EditGate concern="online-communities">
      <RecordSheet tool={tool} base={<OnlineTable />}>
        {children}
      </RecordSheet>
    </EditGate>
  );
}
