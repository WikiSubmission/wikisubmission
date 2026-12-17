"use client";

import { SidebarGroup, SidebarLink, VStack } from "@ws/ui";
import { GLYPH, OverviewGlyph } from "../../../lib/dashboard/glyphs";
import {
  dashboardGroupsFor,
  hasWork,
  isOverview,
  OVERVIEW,
  overviewGroupAt,
  tabAt,
} from "../../../lib/dashboard/tools";
import { DashboardNavigation } from "./dashboard-navigation";
import { useDashboardAccess, useDashboardPath } from "./frame";
import { RequestCount } from "./request-count";

/**
 * The dashboard's navigation on a desk: one flat column. The Overview leads it for a role with
 * work. Then the groups, each named for the work it holds, its name opening the group's own
 * overview, and each section a row beneath; the viewer's own account is the last of them. A
 * section's pages are chosen in the panel, at its head, so the column never opens or shifts
 * under the pointer and holds every section at once.
 */
export function DashboardSidebar() {
  const access = useDashboardAccess();
  const path = useDashboardPath();
  // On an overview no section is the place, so none stands current.
  const work = hasWork(access);
  const front = isOverview(path);
  const group = overviewGroupAt(path);
  const tab = front ? undefined : tabAt(path);
  return (
    <nav
      aria-label="Dashboard"
      className="aside-column sticky hidden w-sidebar shrink-0 flex-col gap-md self-start md:flex"
    >
      <DashboardNavigation>
        <VStack spacing="md">
          {work ? (
            <ul>
              <li>
                <SidebarLink
                  href={OVERVIEW.href}
                  leading={<OverviewGlyph aria-hidden />}
                  current={front && !group}
                >
                  {OVERVIEW.title}
                </SidebarLink>
              </li>
            </ul>
          ) : null}
          {dashboardGroupsFor(access).map((g) => (
            <SidebarGroup
              key={g.id}
              title={g.title}
              {...(work ? { href: g.href, current: group === g.id } : {})}
            >
              {g.tabs.map((item) => {
                const Glyph = GLYPH[item.glyph];
                return (
                  <li key={item.id}>
                    <SidebarLink
                      href={item.href}
                      leading={<Glyph aria-hidden />}
                      current={item.id === tab?.id}
                    >
                      {item.title}
                      {item.id === "requests" ? <RequestCount count={access.requestCount} /> : null}
                    </SidebarLink>
                  </li>
                );
              })}
            </SidebarGroup>
          ))}
        </VStack>
      </DashboardNavigation>
    </nav>
  );
}
