"use client";

import { usePathname, useSelectedLayoutSegments } from "next/navigation";
import { createContext, type ReactNode, useContext, useLayoutEffect, useRef } from "react";
import { type Access, panelHref } from "../../../lib/dashboard/tools";
import { useFindKey } from "./find-key";
import { UnsavedGuard } from "./unsaved";

const DashboardPath = createContext<string | null>(null);
const DashboardAccess = createContext<Access>({ role: null });

/** What the viewer opens, for the navigation the frame draws: the sidebar, the bar, a panel's pages. */
export const useDashboardAccess = () => useContext(DashboardAccess);

/** The page beneath an intercepted sheet remains the selected dashboard tool. */
export function useDashboardPath() {
  const path = usePathname();
  return useContext(DashboardPath) ?? path;
}

/**
 * The dashboard's frame beneath the navbar. A phone also has the dashboard picker; on a desk the
 * sidebar holds the sections and a panel's head holds its section's pages, so there is no second
 * bar to account for.
 * A different section or page starts at the top. Records keep the page's address here, so opening
 * and lowering their sheets leaves the table where it was.
 */
export function DashboardFrame({ access, children }: { access: Access; children: ReactNode }) {
  const segments = useSelectedLayoutSegments();
  const path = `/dashboard/${segments.filter((segment) => !segment.startsWith("(")).join("/")}`;
  const destination = panelHref(path);
  useFindKey();
  const previous = useRef(destination);
  useLayoutEffect(() => {
    if (previous.current !== destination) {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      previous.current = destination;
    }
  }, [destination]);
  return (
    <DashboardAccess.Provider value={access}>
      <DashboardPath.Provider value={path}>
        <UnsavedGuard>
          <div className="under-bar dashboard-frame flex flex-1 flex-col">{children}</div>
        </UnsavedGuard>
      </DashboardPath.Provider>
    </DashboardAccess.Provider>
  );
}
