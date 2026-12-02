import type { ReactNode } from "react";
import { requireTool } from "../../../_frame/access";
import { RecordSheet } from "../../../_frame/record-sheet";
import { DEVICE_PAGE, devices, KIND_LABEL } from "../reads";
import { DeviceTable } from "./device-table";

/**
 * Every device that takes notifications, last seen first: its name with its kind and, when it
 * is off or refused, that beside it, whose it is (an account, or a guest signed out), and when it
 * was last seen. The table finds, narrows and orders what was read (`DeviceTable`). A device
 * opens in the sheet over the table, with what was sent to it. Never its push address or its city.
 */
export default async function DevicesLayout({ children }: { children: ReactNode }) {
  const { tool } = await requireTool("notification-devices");
  const list = await devices();
  return (
    <RecordSheet
      tool={tool}
      base={
        <DeviceTable
          rows={list.map((d) => ({
            id: d.id,
            user_id: d.user_id,
            kind: d.kind,
            label: d.label,
            owner: d.owner,
            enabled: d.enabled,
            disabled_at: d.disabled_at,
            seen_at: d.seen_at,
          }))}
          kinds={Object.entries(KIND_LABEL).map(([id, label]) => ({ id, label }))}
          cap={DEVICE_PAGE}
        />
      }
    >
      {children}
    </RecordSheet>
  );
}
