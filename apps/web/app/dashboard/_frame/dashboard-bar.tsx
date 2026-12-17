"use client";

import {
  ChevronGlyph,
  HStack,
  NavLink,
  Option,
  OptionGroup,
  OptionList,
  PickerButton,
  Sheet,
  Shell,
  VStack,
} from "@ws/ui";
import { useEffect, useState } from "react";
import { GLYPH, OverviewGlyph } from "../../../lib/dashboard/glyphs";
import {
  dashboardGroupsFor,
  hasWork,
  isOverview,
  OVERVIEW,
  overviewGroupAt,
  tabAt,
  toolsFor,
} from "../../../lib/dashboard/tools";
import { useWide } from "../../../lib/reader/wide";
import { DashboardNavigation } from "./dashboard-navigation";
import { useDashboardAccess, useDashboardPath } from "./frame";
import { RequestCount } from "./request-count";

/**
 * The phone's dashboard picker opens the sections in a sheet, the Overview
 * leading for a role with work, then each group with its own overview first and its sections
 * beneath. A section's pages are chosen in the panel, at its head, as on a desk.
 */
export function DashboardBar() {
  const access = useDashboardAccess();
  const path = useDashboardPath();
  const front = isOverview(path);
  const group = overviewGroupAt(path);
  const tab = front ? undefined : tabAt(path);

  const wide = useWide();
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const open = openedAt === path;
  const groups = dashboardGroupsFor(access);
  const work = hasWork(access);
  const close = () => setOpenedAt(null);
  useEffect(() => {
    if (wide || (openedAt && openedAt !== path)) setOpenedAt(null);
  }, [wide, openedAt, path]);
  const here = tab?.title ?? groups.find((g) => g.id === group)?.title ?? OVERVIEW.title;
  return (
    <div className="bar-glass sticky top-hit z-subbar md:hidden">
      <Shell>
        {/* The trail as the site's other bars set it (`SectionBar`). */}
        <HStack spacing="xs" className="h-hit">
          <NavLink href={OVERVIEW.href} font="label-sm" color="tertiary">
            Dashboard
          </NavLink>
          <ChevronGlyph color="tertiary" aria-hidden />
          <PickerButton
            open={open}
            aria-label={`Dashboard navigation, ${here}`}
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => setOpenedAt(open ? null : path)}
            className="min-w-0"
          >
            <span className="truncate">{here}</span>
          </PickerButton>
          {open ? (
            <Sheet open anchor="top" title="Dashboard" onClose={close} scroll="child">
              <VStack spacing="md" className="min-h-0">
                <DashboardNavigation onPick={close}>
                  <OptionList>
                    {work ? (
                      <Option
                        href={OVERVIEW.href}
                        leading={<OverviewGlyph aria-hidden />}
                        title={OVERVIEW.title}
                        selected={front && !group}
                        onClick={close}
                      />
                    ) : null}
                    {groups.map((g) => (
                      <OptionGroup key={g.id} heading={g.title}>
                        {work ? (
                          <Option
                            href={g.href}
                            leading={<OverviewGlyph aria-hidden />}
                            title={`${g.title} overview`}
                            selected={group === g.id}
                            onClick={close}
                          />
                        ) : null}
                        {g.tabs.map((item) => {
                          const Glyph = GLYPH[item.glyph];
                          return (
                            <Option
                              key={item.id}
                              href={toolsFor(access, item.id)[0]?.href ?? item.href}
                              leading={<Glyph aria-hidden />}
                              title={
                                <>
                                  {item.title}
                                  {item.id === "requests" ? (
                                    <RequestCount count={access.requestCount} />
                                  ) : null}
                                </>
                              }
                              selected={item.id === tab?.id}
                              onClick={close}
                            />
                          );
                        })}
                      </OptionGroup>
                    ))}
                  </OptionList>
                </DashboardNavigation>
              </VStack>
            </Sheet>
          ) : null}
        </HStack>
      </Shell>
    </div>
  );
}
