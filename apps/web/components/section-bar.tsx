"use client";

import { isLive, OVERVIEW, type SiteGroup } from "@ws/site";
import {
  ChevronGlyph,
  cn,
  focusRing,
  HStack,
  Menu,
  NavLink,
  Option,
  OptionList,
  PickerButton,
  Shell,
  Spacer,
  Text,
} from "@ws/ui";
import { type ReactNode, useRef, useState } from "react";

/**
 * A site-map group's breadcrumb and picker, beneath the navbar on the group's pages (the legal
 * pages). Its links go through the router, as the navbar's do, so changing page keeps the app.
 * `trailing` sits at the bar's far end: a glyph for the section's own place, as Scripture's
 * Bookmarks.
 */
export function SectionBar({
  selected,
  group,
  trailing,
}: {
  selected: string;
  group: SiteGroup;
  trailing?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);

  const here = group.links.find((l) => l.href === selected);

  return (
    <div className="bar-glass sticky top-hit z-subbar">
      <Shell>
        <HStack as="nav" spacing="xs" aria-label={group.label} className="h-hit">
          {/* The group's name leads back to its own page, the trail's first step. */}
          {group.home ? (
            <NavLink
              href={group.home}
              font="label-sm"
              color="tertiary"
              className={cn("rounded-control", focusRing)}
            >
              {group.label}
            </NavLink>
          ) : (
            <Text as="span" font="label-sm" color="tertiary">
              {group.label}
            </Text>
          )}
          <ChevronGlyph color="tertiary" aria-hidden />
          <PickerButton
            ref={anchor}
            open={open}
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            {here?.formal ?? here?.label ?? OVERVIEW}
          </PickerButton>
          <Menu anchor={anchor} open={open} onClose={() => setOpen(false)} aria-label={group.label}>
            <OptionList>
              {group.links.filter(isLive).map((l) => (
                <Option
                  key={l.href}
                  href={l.href}
                  title={l.formal ?? l.label}
                  selected={l.href === selected}
                  onClick={() => setOpen(false)}
                />
              ))}
            </OptionList>
          </Menu>
          {trailing ? (
            <>
              <Spacer />
              {trailing}
            </>
          ) : null}
        </HStack>
      </Shell>
    </div>
  );
}
