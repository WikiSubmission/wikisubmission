import type { ReactNode } from "react";
import { toolById } from "../../../../../lib/dashboard/tools";
import { requireTool } from "../../../_frame/access";
import { ActivityDeviceSheet } from "./device-sheet";

/** Activity, with a device opened from it in a sheet over it (`@device`). */
export default async function ActivityLayout({
  children,
  device,
}: {
  children: ReactNode;
  device: ReactNode;
}) {
  await requireTool("notification-activity");
  return (
    <ActivityDeviceSheet
      devices={toolById("notification-devices").href}
      base={toolById("notification-activity").href}
      device={device}
    >
      {children}
    </ActivityDeviceSheet>
  );
}
