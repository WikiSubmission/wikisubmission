"use client";

import {
  ChevronGlyph,
  GlyphButton,
  Menu,
  Option,
  OptionList,
  SidebarGroup,
  SidebarLink,
  VStack,
} from "@ws/ui";
import { useState } from "react";
import { GLYPH, OverviewGlyph } from "../../../lib/dashboard/glyphs";
import {
  dashboardGroupsFor,
  hasWork,
  isOverview,
  OVERVIEW,
  overviewGroupAt,
  type Tool,
  tabAt,
  toolAt,
  toolsFor,
} from "../../../lib/dashboard/tools";
import { DashboardNavigation } from "./dashboard-navigation";
import { useDashboardAccess, useDashboardPath } from "./frame";
import { RequestCount } from "./request-count";

/**
 * The dashboard's navigation on a desk: one flat column. The Overview leads it for a role with
 * work. Then the groups, each named for the work it holds, its name opening the group's own
 * overview, and each section a row beneath; the viewer's own account is the last of them. A menu beside a
 * section opens any of its pages without moving the rows beneath it.
 */
export function DashboardSidebar() {
  const access = useDashboardAccess();
  const path = useDashboardPath();
  // On an overview no section is the place, so none stands current.
  const work = hasWork(access);
  const front = isOverview(path);
  const group = overviewGroupAt(path);
  const tool = toolAt(path);
  const tab = front ? undefined : tabAt(path);
  return (
    <nav
      aria-label="Dashboard"
      className="dashboard-sidebar sticky self-start hidden w-sidebar flex-col py-lg md:flex"
    >
      <div className="card-surface flex min-h-0 flex-1 flex-col gap-md rounded-card p-sm">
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
                  const pages = toolsFor(access, item.id);
                  return (
                    <li key={item.id}>
                      <SidebarLink
                        href={pages[0]?.href ?? item.href}
                        leading={<Glyph aria-hidden />}
                        current={item.id === tab?.id}
                        accessory={
                          pages.length > 1 ? (
                            <PageMenu title={item.title} pages={pages} current={tool?.id} />
                          ) : null
                        }
                      >
                        {item.title}
                        {item.id === "requests" ? (
                          <RequestCount count={access.requestCount} />
                        ) : null}
                      </SidebarLink>
                    </li>
                  );
                })}
              </SidebarGroup>
            ))}
          </VStack>
        </DashboardNavigation>
      </div>
    </nav>
  );
}

function PageMenu({
  title,
  pages,
  current,
}: {
  title: string;
  pages: readonly Tool[];
  current: string | undefined;
}) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const close = () => setAnchor(null);
  const label = `${title} pages`;
  return (
    <>
      <GlyphButton
        aria-label={label}
        aria-expanded={!!anchor}
        onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
      >
        <ChevronGlyph direction="down" aria-hidden />
      </GlyphButton>
      <Menu anchor={anchor} open={!!anchor} onClose={close} aria-label={label}>
        <OptionList>
          {pages.map((page) => (
            <Option
              key={page.id}
              href={page.href}
              title={page.title}
              selected={current === page.id}
              onClick={close}
            />
          ))}
        </OptionList>
      </Menu>
    </>
  );
}
