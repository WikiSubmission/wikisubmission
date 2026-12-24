"use client";

import { LiquidGlass } from "@ws/ui";
import { type ReactNode, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

const still = () => () => {};

/**
 * What can be done with the things chosen on the page, floating at the foot of the window where the
 * Line stands on a record's page, so it is in reach however far the list has scrolled. It is there
 * while something is chosen and moves nothing as it comes.
 */
export function FlowFoot({ label, children }: { label: string; children: ReactNode }) {
  const body = useSyncExternalStore(
    still,
    () => document.body,
    () => null,
  );
  return body
    ? createPortal(
        <section
          aria-label={label}
          className="line-foot glass-float enter flex flex-wrap items-center gap-sm rounded-sheet p-xs ps-md"
        >
          <LiquidGlass floating kind="surface" />
          {children}
        </section>,
        body,
      )
    : null;
}
