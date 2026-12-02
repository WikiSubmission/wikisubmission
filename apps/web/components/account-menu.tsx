"use client";

import { site } from "@ws/site";
import {
  Avatar,
  BookmarkGlyph,
  HeartGlyph,
  HistoryGlyph,
  Menu,
  Option,
  OptionGroup,
  OptionList,
  PersonGlyph,
  SignOutGlyph,
  TableGlyph,
  Text,
  Tooltip,
} from "@ws/ui";
import { useId, useRef, useState } from "react";
import { BOOKMARKS } from "../content/bookmarks";
import { HISTORY } from "../content/history";
import type { Viewer } from "../lib/auth/server";
import { GLYPH } from "../lib/dashboard/glyphs";
import { roleLabel } from "../lib/dashboard/roles";
import { accountTabsFor } from "../lib/dashboard/tools";
import { FAVORITES_HREF } from "../lib/music";

/**
 * The signed-in person at the navbar's end: their picture (their first letter where they have
 * none), which opens their menu beneath it. The menu is in sections, each parted by a hairline
 * across the card: who is signed in, with their role, and the dashboard; their own account's
 * pages (their profile, notifications, settings and, once they have any, edit access); what they
 * keep (their bookmarks, their history and their tracks); and Sign out alone at the end. It is
 * the one account menu on every page; the dashboard's sidebar lists the same account pages.
 */
export function AccountMenu({
  viewer,
  className,
  onOpen,
}: {
  viewer: Viewer;
  className: string;
  /** Called as the menu opens, so the bar's own panel closes. */
  onOpen: () => void;
}) {
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const form = useId();
  const close = () => setOpen(false);
  const pages = accountTabsFor(viewer);
  return (
    <>
      <Tooltip label="Account">
        <button
          ref={anchor}
          type="button"
          aria-label={`Account, ${viewer.name}`}
          aria-haspopup="dialog"
          aria-expanded={open}
          className={className}
          onClick={() => {
            if (!open) onOpen();
            setOpen(!open);
          }}
        >
          <Avatar name={viewer.name} src={viewer.avatar} size="small" />
        </button>
      </Tooltip>
      <Menu anchor={anchor} open={open} onClose={close} aria-label="Account">
        <OptionList>
          <OptionGroup aria-label="You">
            <div className="flex min-w-0 flex-col px-md pt-xs pb-sm">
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
            <Option
              href={site.dashboard}
              leading={<TableGlyph aria-hidden />}
              title="Dashboard"
              onClick={close}
            />
          </OptionGroup>
          <OptionGroup aria-label="Your account">
            {pages.map((page) => {
              const Glyph = GLYPH[page.glyph];
              return (
                <Option
                  key={page.id}
                  href={page.href}
                  leading={<Glyph aria-hidden />}
                  title={page.title}
                  onClick={close}
                />
              );
            })}
          </OptionGroup>
          <OptionGroup aria-label="Kept">
            <Option
              href={site.bookmarks}
              leading={<BookmarkGlyph aria-hidden />}
              title={BOOKMARKS}
              onClick={close}
            />
            <Option
              href={site.history}
              leading={<HistoryGlyph aria-hidden />}
              title={HISTORY}
              onClick={close}
            />
            <Option
              href={FAVORITES_HREF}
              leading={<HeartGlyph aria-hidden />}
              title="Favorite tracks"
              onClick={close}
            />
          </OptionGroup>
          <OptionGroup>
            <Option
              leading={<SignOutGlyph aria-hidden />}
              title="Sign out"
              destructive
              type="submit"
              form={form}
            />
          </OptionGroup>
        </OptionList>
      </Menu>
      <form id={form} action="/auth/signout" method="post" hidden />
    </>
  );
}

/**
 * A stranger's account control: the person glyph opens a short menu rather than leaving for the
 * sign-in page at once, so the way in is chosen, and what a guest already keeps in this browser
 * (bookmarks, history, favorite tracks) is a press away.
 */
export function GuestMenu({ className, onOpen }: { className: string; onOpen: () => void }) {
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Tooltip label="Account">
        <button
          ref={anchor}
          type="button"
          aria-label="Account"
          aria-haspopup="dialog"
          aria-expanded={open}
          className={className}
          onClick={() => {
            if (!open) onOpen();
            setOpen(!open);
          }}
        >
          <PersonGlyph />
        </button>
      </Tooltip>
      <Menu anchor={anchor} open={open} onClose={close} aria-label="Account">
        <OptionList>
          <OptionGroup>
            <Option
              href={site.signIn}
              leading={<PersonGlyph aria-hidden />}
              title="Sign in"
              subtitle={site.signInWays}
              onClick={close}
            />
          </OptionGroup>
          <OptionGroup aria-label="Kept here">
            <Option
              href={site.bookmarks}
              leading={<BookmarkGlyph aria-hidden />}
              title={BOOKMARKS}
              onClick={close}
            />
            <Option
              href={site.history}
              leading={<HistoryGlyph aria-hidden />}
              title={HISTORY}
              onClick={close}
            />
            <Option
              href={FAVORITES_HREF}
              leading={<HeartGlyph aria-hidden />}
              title="Favorite tracks"
              onClick={close}
            />
          </OptionGroup>
        </OptionList>
      </Menu>
    </>
  );
}
