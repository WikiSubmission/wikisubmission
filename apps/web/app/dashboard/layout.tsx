import { atLeast } from "@ws/db";
import { Shell } from "@ws/ui";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requireViewer } from "../../lib/auth/server";
import { NOINDEX } from "../../lib/meta/page-meta";
import { DashboardBar } from "./_frame/dashboard-bar";
import { DashboardFrame } from "./_frame/frame";
import { DashboardSidebar } from "./_frame/sidebar";
import { waiting } from "./organization/requests/reads";

export const metadata: Metadata = { robots: NOINDEX };

/** A shared sidebar on desktop and a page picker on mobile. Each route supplies
 * the full-width header, its controls and the content beside the sidebar. */
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const viewer = await requireViewer("member");
  // Only what navigation reads goes to the client.
  let requestCount: number | undefined;
  if (atLeast(viewer.role, "developer")) {
    try {
      const open = await waiting();
      requestCount = open.requests + open.suggestions;
    } catch (error) {
      console.error("dashboard requests:", error);
    }
  }
  const access = {
    role: viewer.role,
    concerns: viewer.concerns,
    ...(requestCount === undefined ? {} : { requestCount }),
  };
  return (
    <DashboardFrame access={access}>
      <DashboardBar />
      <Shell className="dashboard-shell">
        <DashboardSidebar />
        {children}
      </Shell>
    </DashboardFrame>
  );
}
