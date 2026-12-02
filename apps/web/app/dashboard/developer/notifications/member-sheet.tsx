"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { SheetFrame } from "../../_frame/sheet-frame";

/** Keep the notification view and its filters beneath an account opened from it. */
export function NotificationMemberSheet({
  children,
  member,
}: {
  children: ReactNode;
  member: ReactNode;
}) {
  const path = usePathname();
  const search = useSearchParams().toString();
  const open = path.startsWith("/dashboard/organization/members/");
  const [origin, setOrigin] = useState("/dashboard/developer/notifications/activity");
  useEffect(() => {
    if (!open) setOrigin(`${path}${search ? `?${search}` : ""}`);
  }, [open, path, search]);
  return (
    <SheetFrame
      baseHref={origin}
      base={children}
      open={open}
      trail={(named) => ({ title: named?.title ?? "Member", caption: named?.caption })}
    >
      {member}
    </SheetFrame>
  );
}
