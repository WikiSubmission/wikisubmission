"use client";

import { site } from "@ws/site";
import {
  Avatar,
  BookmarkGlyph,
  GridGlyph,
  HeartGlyph,
  HistoryGlyph,
  HStack,
  Menu,
  Option,
  OptionGroup,
  OptionList,
  PersonGlyph,
  SignOutGlyph,
  Text,
  Tooltip,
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
        <OptionList>
          {viewer ? (
            <>
              <OptionGroup aria-label="You">
                <HStack spacing="sm" className="px-md py-sm">
                  <Avatar name={viewer.name} src={viewer.avatar} />
                  <div className="flex min-w-0 flex-col">
                    <Text as="span" font="label" className="truncate">
                      {viewer.name}
                    </Text>
                    {viewer.email ? (
                      <Text as="span" font="caption" className="truncate">
                        {viewer.email}
                      </Text>
                    ) : null}
                    <Text as="span" font="caption" color="tertiary">
                      {roleLabel(viewer.role)}
                    </Text>
                  </div>
                </HStack>
              </OptionGroup>
              <OptionGroup aria-label="Your account">
                {hasWork(viewer) ? (
                  <Option
                    href={site.dashboard}
                    leading={<GridGlyph aria-hidden />}
                    title="Dashboard"
                    selected={current(site.dashboard) && !pages.some((page) => current(page.href))}
                    onClick={close}
                  />
                ) : null}
                {pages.map((page) => {
                  const Glyph = GLYPH[page.glyph];
                  return (
                    <Option
                      key={page.id}
                      href={page.href}
                      leading={<Glyph aria-hidden />}
                      selected={current(page.href)}
                      title={page.title}
                      onClick={close}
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
          <OptionGroup heading={viewer ? "Saved" : "On this device"}>
            {kept.map(({ href, title, glyph: Glyph }) => (
              <Option
                key={href}
                href={href}
                leading={<Glyph aria-hidden />}
                title={title}
                selected={current(href)}
                onClick={close}
              />
            ))}
          </OptionGroup>
          {viewer ? (
            <OptionGroup>
              <Option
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
