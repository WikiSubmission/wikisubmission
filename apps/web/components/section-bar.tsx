"use client";

import { isLive, OVERVIEW, type SiteGroup } from "@ws/site";
import {
  ChevronGlyph,
  cn,
  focusRing,
  GlyphButton,
  HStack,
  Menu,
  NavLink,
  Option,
  OptionList,
  PickerButton,
  Shell,
  Spacer,
  Text,
  UI_COPY,
} from "@ws/ui";
import { createContext, type ReactNode, useContext, useRef, useState } from "react";

/** The way back from a page beneath the bar's selected one: where it goes, by name, and going there. */
export interface SectionBack {
  /** Named for where it goes, where that page's name is known. */
  label?: string | undefined;
  onBack: () => void;
}

/**
 * Set while the page shown is one beneath the bar's selected page (a sura, beneath the Quran):
 * the frame that keeps the bar above its pages gives the way back, which leads the bar, and the
 * selected page's name then leads back to it.
 */
export const SectionBackContext = createContext<SectionBack | null>(null);

/**
 * A site-map group's breadcrumb and picker, beneath the navbar on the group's pages (the legal
 * pages). Its links go through the router, as the navbar's do, so changing page keeps the app.
 * `trailing` sits at the bar's far end: a glyph for the section's own place, as Scripture's
 * Bookmarks. On a page beneath the selected one (`SectionBackContext`) a round glass Back leads
 * the bar, as the dashboard's does, and the selected page's name is the trail's next step back, a
 * link, where on the page itself it is the picker.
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
  const back = useContext(SectionBackContext);
  const inside = Boolean(back);

  const here = group.links.find((l) => l.href === selected);

  return (
    <div className="bar-glass sticky top-hit z-subbar">
      <Shell>
        <HStack as="nav" spacing="xs" aria-label={group.label} className="h-hit">
          {back ? (
            <GlyphButton
              variant="glass"
              aria-label={back.label ? UI_COPY.backTo(back.label) : UI_COPY.back}
              title={back.label ? UI_COPY.backTo(back.label) : UI_COPY.back}
              className="me-xs"
              onClick={back.onBack}
            >
              <ChevronGlyph direction="back" />
            </GlyphButton>
          ) : null}
          {/* The group's name leads back to its own page, the trail's first step. On a phone,
              beside Back, the row has room for the page's name alone, so the step stands down
              rather than wrap the name onto a second line. */}
          <span className={cn("contents", inside && "max-md:hidden")}>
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
          </span>
          {inside && here ? (
            <NavLink href={here.href} font="label-sm" className={cn("rounded-control", focusRing)}>
              {here.formal ?? here.label}
            </NavLink>
          ) : (
            <PickerButton
              ref={anchor}
              open={open}
              aria-haspopup="dialog"
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
            >
              {here?.formal ?? here?.label ?? OVERVIEW}
            </PickerButton>
          )}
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
