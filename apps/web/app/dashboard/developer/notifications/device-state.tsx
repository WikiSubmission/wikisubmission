import { Pill } from "@ws/ui";
import type { Device } from "./reads";

/**
 * Where a device stands when it is not taking notifications: turned off (by its owner or an
 * admin) or refused by its service. A device that is on draws nothing, since taking them is what
 * it is there to do.
 */
export function DeviceState({ device }: { device: Pick<Device, "enabled" | "disabled_at"> }) {
  if (device.disabled_at)
    return (
      <Pill size="small" tone="danger">
        Refused
      </Pill>
    );
  if (!device.enabled) return <Pill size="small">Off</Pill>;
  return null;
}
