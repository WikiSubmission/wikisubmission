"use client";

import { site } from "@ws/site";
import {
  Avatar,
  BookmarkGlyph,
  cn,
  GridGlyph,
  HeartGlyph,
  HistoryGlyph,
  HStack,
  Menu,
  Option,
  OptionGroup,
  OptionList,
  PersonGlyph,
  Pill,
  SignOutGlyph,
  Text,
  Tooltip,
  VStack,
} from "@ws/ui";
import { usePathname } from "next/navigation";
import { useId, useRef } from "react";
import { BOOKMARKS } from "../content/bookmarks";
import { HISTORY } from "../content/history";
import type { Viewer } from "../lib/auth/server";
import { GLYPH } from "../lib/dashboard/glyphs";
import { roleLabel } from "../lib/dashboard/roles";
import { accountTabsFor, hasWork } from "../lib/dashboard/tools";
import { FAVORITES_HREF } from "../lib/music";

const row = "rounded-control px-sm";

const kept = [
  { href: site.bookmarks, title: BOOKMARKS, glyph: BookmarkGlyph },
  { href: site.history, title: HISTORY, glyph: HistoryGlyph },
  { href: FAVORITES_HREF, title: "Favorite tracks", glyph: HeartGlyph },
];

/** The navbar owns both menus so opening one always dismisses the other. */
export function AccountMenu({
  viewer,
  className,
  open,
  onOpenChange,
}: {
  viewer: Viewer | null;
  className: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const anchor = useRef<HTMLButtonElement>(null);
  const form = useId();
  const path = usePathname();
  const close = () => onOpenChange(false);
  const current = (href: string) => path === href || path.startsWith(`${href}/`);
  const pages = viewer ? accountTabsFor(viewer) : [];
  const destination = (href: string) => {
    const selected =
      current(href) && (href !== site.dashboard || !pages.some((page) => current(page.href)));
    return {
      href,
      selected,
      onClick: close,
      className: cn(viewer && row, viewer && selected && "bg-fill"),
    };
  };
  return (
    <>
      <Tooltip label="Account">
        <button
          ref={anchor}
          type="button"
          aria-label={viewer ? `Account, ${viewer.name}` : "Account"}
          aria-haspopup="dialog"
          aria-expanded={open}
          className={className}
          onClick={() => onOpenChange(!open)}
        >
          {viewer ? (
            <Avatar name={viewer.name} src={viewer.avatar} size="small" />
          ) : (
            <PersonGlyph />
          )}
        </button>
      </Tooltip>
      <Menu anchor={anchor} trailing open={open} onClose={close} aria-label="Account">
        <OptionList className={viewer ? "w-figure-hero max-w-full" : undefined}>
          {viewer ? (
            <>
              <OptionGroup aria-label="You">
                <HStack spacing="sm" className="px-md py-sm">
                  <Avatar name={viewer.name} src={viewer.avatar} size="large" />
                  <VStack spacing="xs" className="min-w-0 flex-1">
                    <HStack spacing="xs" wrap>
                      <Text as="span" font="label" color="primary" className="wrap-anywhere">
                        {viewer.name}
                      </Text>
                      <Pill size="small">{roleLabel(viewer.role)}</Pill>
                    </HStack>
                    {viewer.email ? (
                      <Text as="span" font="caption" color="secondary" className="wrap-anywhere">
                        {viewer.email}
                      </Text>
                    ) : null}
                  </VStack>
                </HStack>
              </OptionGroup>
              <OptionGroup aria-label="Your account" className="px-xs">
                {hasWork(viewer) ? (
                  <Option
                    {...destination(site.dashboard)}
                    leading={<GridGlyph aria-hidden />}
                    title="Dashboard"
                  />
                ) : null}
                {pages.map((page) => {
                  const Glyph = GLYPH[page.glyph];
                  return (
                    <Option
                      key={page.id}
                      {...destination(page.href)}
                      leading={<Glyph aria-hidden />}
                      title={page.title}
                    />
                  );
                })}
              </OptionGroup>
            </>
          ) : (
            <OptionGroup>
              <Option
                href={site.signIn}
                leading={<PersonGlyph aria-hidden />}
                title="Sign in"
                subtitle={site.signInWays}
                onClick={close}
              />
            </OptionGroup>
          )}
          <OptionGroup
            aria-label={viewer ? "Saved" : undefined}
            heading={viewer ? undefined : "On this device"}
            className={viewer ? "px-xs" : undefined}
          >
            {kept.map(({ href, title, glyph: Glyph }) => (
              <Option
                key={href}
                {...destination(href)}
                leading={<Glyph aria-hidden />}
                title={title}
              />
            ))}
          </OptionGroup>
          {viewer ? (
            <OptionGroup className="px-xs">
              <Option
                className={row}
                leading={<SignOutGlyph aria-hidden />}
                title="Sign out"
                destructive
                type="submit"
                form={form}
              />
            </OptionGroup>
          ) : null}
        </OptionList>
      </Menu>
      {viewer ? <form id={form} action="/auth/signout" method="post" hidden /> : null}
    </>
  );
}
