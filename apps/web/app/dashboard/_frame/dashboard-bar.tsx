"use client";

import { HStack, Menu, Option, OptionGroup, OptionList, PickerButton, Shell } from "@ws/ui";
import { useRef, useState } from "react";
import { GLYPH, OverviewGlyph } from "../../../lib/dashboard/glyphs";
import {
  dashboardGroupsFor,
  hasWork,
  isOverview,
  OVERVIEW,
  overviewGroupAt,
  tabAt,
} from "../../../lib/dashboard/tools";
import { useDashboardAccess, useDashboardPath } from "./frame";
import { RequestCount } from "./request-count";

/**
 * The phone's dashboard bar: the picker alone, carrying what the desk sidebar does, the Overview
 * leading for a role with work, then each group with its own overview first and its sections
 * beneath. A section's pages are chosen in the panel, at its head, as on a desk.
 */
export function DashboardBar() {
  const access = useDashboardAccess();
  const path = useDashboardPath();
  const front = isOverview(path);
  const group = overviewGroupAt(path);
  const tab = front ? undefined : tabAt(path);
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const groups = dashboardGroupsFor(access);
  const work = hasWork(access);
  const close = () => setOpen(false);
  const here = tab?.title ?? groups.find((g) => g.id === group)?.title ?? OVERVIEW.title;
  return (
    <div className="bar-glass sticky top-hit z-subbar md:hidden">
      <Shell>
        <HStack spacing="md" alignment="stretch" className="h-hit">
          <span ref={anchor} className="flex min-w-0 items-center">
            <PickerButton
              open={open}
              aria-label="Dashboard navigation"
              aria-haspopup="dialog"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              className="max-w-full"
            >
              <span className="truncate">{here}</span>
            </PickerButton>
          </span>
          <Menu anchor={anchor} open={open} onClose={close} aria-label="Dashboard navigation" wide>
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
                      title="Overview"
                      selected={group === g.id}
                      onClick={close}
                    />
                  ) : null}
                  {g.tabs.map((item) => {
                    const Glyph = GLYPH[item.glyph];
                    return (
                      <Option
                        key={item.id}
                        href={item.href}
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
          </Menu>
        </HStack>
      </Shell>
    </div>
  );
}
