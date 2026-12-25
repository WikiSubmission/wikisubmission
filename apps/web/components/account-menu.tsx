"use client";

import { atLeast } from "@ws/db";
import { site } from "@ws/site";
import {
  Avatar,
  BookmarkGlyph,
  GlyphButton,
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
  open,
  onOpenChange,
}: {
  viewer: Viewer | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const anchor = useRef<HTMLButtonElement>(null);
  const form = useId();
  const path = usePathname();
  const close = () => onOpenChange(false);
  const current = (href: string) => path === href || path.startsWith(`${href}/`);
  const pages = viewer ? accountTabsFor(viewer) : [];
  // The person's own row leads to Profile, so the rows beneath it are the pages after it.
  const profile = pages.find((page) => page.id === "profile");
  const destination = (href: string) => ({
    href,
    selected:
      current(href) && (href !== site.dashboard || !pages.some((page) => current(page.href))),
    onClick: close,
  });
  return (
    <>
      <Tooltip label="Account">
        <GlyphButton
          ref={anchor}
          variant="glass"
          aria-label={viewer ? `Account, ${viewer.name}` : "Account"}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => onOpenChange(!open)}
        >
          {viewer ? (
            <Avatar name={viewer.name} src={viewer.avatar} size="small" />
          ) : (
            <PersonGlyph />
          )}
        </GlyphButton>
      </Tooltip>
      <Menu anchor={anchor} trailing open={open} onClose={close} aria-label="Account">
        <OptionList>
          {viewer ? (
            <>
              {profile ? (
                <OptionGroup>
                  <Option
                    {...destination(profile.href)}
                    leading={<Avatar name={viewer.name} src={viewer.avatar} size="large" />}
                    title={
                      <HStack as="span" spacing="xs" wrap>
                        <span className="sr-only">{profile.title}</span>
                        <Text as="span" font="label" color="primary" className="wrap-anywhere">
                          {viewer.name}
                        </Text>
                        {/* Every account is a member, so only a role above it is said, as in the apps. */}
                        {atLeast(viewer.role, "contributor") ? (
                          <Pill size="small">{roleLabel(viewer.role)}</Pill>
                        ) : null}
                      </HStack>
                    }
                    subtitle={
                      viewer.email ? (
                        <span className="wrap-anywhere">{viewer.email}</span>
                      ) : undefined
                    }
                    opens={!current(profile.href)}
                  />
                </OptionGroup>
              ) : null}
              <OptionGroup aria-label="Your account">
                {hasWork(viewer) ? (
                  <Option
                    {...destination(site.dashboard)}
                    leading={<GridGlyph aria-hidden />}
                    title="Dashboard"
                  />
                ) : null}
                {pages.map((page) => {
                  if (page === profile) return null;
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
