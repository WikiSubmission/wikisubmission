"use client";

import { cn, Shell, Text } from "@ws/ui";
import type { ReactNode } from "react";
import { usePinnedBar } from "../../../components/pinned-bar";

export function DashboardTools({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const { mark, row, pinned } = usePinnedBar();
  return (
    <>
      <div className="dashboard-tools h-0 self-start" aria-hidden>
        <div ref={mark} />
      </div>
      <div ref={row} className="dashboard-tools sticky z-subbar" data-pinned-bar={pinned}>
        <div
          aria-hidden
          data-pinned={pinned}
          className={cn(
            "bar-glass pinned-ground absolute inset-0 transition-opacity duration-settle ease-settle",
            !pinned && "opacity-0",
          )}
        />
        <Shell>
          <div className="relative flex h-hit min-w-0 items-center">
            <div
              aria-hidden
              className={cn(
                "hidden min-w-0 transition-[grid-template-columns,opacity] duration-settle ease-settle md:grid",
                pinned ? "grid-cols-[minmax(0,1fr)]" : "grid-cols-[minmax(0,0fr)] opacity-0",
              )}
            >
              <Text
                as="span"
                font="label-sm"
                className="pinned-title overflow-hidden whitespace-nowrap"
              >
                <span className="pe-md">{title}</span>
              </Text>
            </div>
            <div className="-m-sm scroll-quiet flex min-w-0 flex-1 items-center gap-sm overflow-x-auto p-sm">
              {children}
              {actions ? <div className="ms-auto shrink-0">{actions}</div> : null}
            </div>
          </div>
        </Shell>
      </div>
    </>
  );
}
