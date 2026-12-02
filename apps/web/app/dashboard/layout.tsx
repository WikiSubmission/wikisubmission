import { atLeast } from "@ws/db";
import { Shell } from "@ws/ui";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { authClient, requireViewer } from "../../lib/auth/server";
import { NOINDEX } from "../../lib/meta/page-meta";
import { DashboardBar } from "./_frame/dashboard-bar";
import { DashboardFrame } from "./_frame/frame";
import { DashboardSidebar } from "./_frame/sidebar";

export const metadata: Metadata = { robots: NOINDEX };

/**
 * The frame for every dashboard page. On a desk, the sidebar at the leading edge holds the work
 * groups and their sections, while the panel takes the rest of
 * the column and scrolls within it (`dashboard-shell`, `dashboard-scroll`). On a phone the same
 * navigation folds into one bar and the page scrolls as any does. The frame is the one page column, so a section's main draws no
 * column of its own, and the site's footer stays off it (`SiteFooter`), since a footer beneath
 * the desk would pull the sidebar up with it. A stranger loading any dashboard address is sent to
 * sign in from here, before any page's own gate runs, so the address they return to is
 * `requireViewer`'s default rather than one written here.
 */
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const viewer = await requireViewer("member");
  // Only what navigation reads goes to the client.
  let requestCount: number | undefined;
  if (atLeast(viewer.role, "developer")) {
    try {
      const db = await authClient();
      const [requests, suggestions] = await Promise.all([
        db
          .from("contribution_requests")
          .select("id", { count: "exact", head: true })
          .eq("status", "pending"),
        db.from("suggestions").select("id", { count: "exact", head: true }).eq("status", "open"),
      ]);
      if (requests.error || suggestions.error) throw requests.error ?? suggestions.error;
      requestCount = (requests.count ?? 0) + (suggestions.count ?? 0);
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
      <Shell className="dashboard-shell flex flex-1 items-start gap-md pt-lg pb-section-md md:pt-0 md:pb-0">
        <DashboardSidebar />
        {/* On a desk the content scrolls here, without a bar, the sidebar beside it holding still. */}
        <div className="dashboard-scroll scroll-quiet flex min-w-0 flex-1 flex-col">{children}</div>
      </Shell>
    </DashboardFrame>
  );
}
