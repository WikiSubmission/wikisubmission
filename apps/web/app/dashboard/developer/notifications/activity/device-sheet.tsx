"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { SheetFrame } from "../../../_frame/sheet-frame";

/**
 * A device opened from Activity, in a sheet over it rather than over Devices: Activity, with its
 * filter, waits beneath and returns as it was when the sheet lowers.
 */
export function ActivityDeviceSheet({
  devices,
  base,
  device,
  children,
}: {
  /** Devices' own address; a device is at one beneath it. */
  devices: string;
  /** Activity's address, where lowering returns to before Activity is seen with a filter. */
  base: string;
  device: ReactNode;
  children: ReactNode;
}) {
  const path = usePathname();
  const search = useSearchParams().toString();
  const open = path.startsWith(`${devices}/`);
  // Activity as it was, its filter too, for lowering to return to.
  const [origin, setOrigin] = useState(base);
  useEffect(() => {
    if (!open) setOrigin(`${path}${search ? `?${search}` : ""}`);
  }, [open, path, search]);
  return (
    <SheetFrame
      baseHref={origin}
      base={children}
      open={open}
      trail={(named) => ({ title: named?.title ?? "Device", caption: named?.caption })}
    >
      {open ? device : null}
    </SheetFrame>
  );
}
