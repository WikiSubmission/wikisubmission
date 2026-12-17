"use client";

import { SidebarLink, Text, VStack } from "@ws/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { GLYPH, OverviewGlyph } from "../../../lib/dashboard/glyphs";
import { findDashboardPages, hasWork, OVERVIEW, toolAt } from "../../../lib/dashboard/tools";
import { plural } from "../../../lib/format";
import { DashboardSearch } from "./dashboard-search";
import { useDashboardAccess, useDashboardPath } from "./frame";

/** Keep the field in reach while the navigation scrolls on either side of the breakpoint. */
export function DashboardNavigation({
  children,
  onPick,
}: {
  children: ReactNode;
  onPick?: () => void;
}) {
  const access = useDashboardAccess();
  const path = useDashboardPath();
  const [query, setQuery] = useState("");
  const [previous, setPrevious] = useState(path);
  if (path !== previous) {
    setPrevious(path);
    setQuery("");
  }
  const search = useRef<HTMLInputElement | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const pages = findDashboardPages(access, query);
  const searching = Boolean(query.trim());
  const current = toolAt(path);
  const reset = () => {
    setQuery("");
    onPick?.();
  };
  useEffect(() => {
    const container = list.current;
    if (!container || !path) return;
    if (searching) container.scrollTop = 0;
    else {
      // Keep the selection in the list without scrolling the page past its header.
      const active = container.querySelector('[aria-current="page"]')?.getBoundingClientRect();
      if (!active) return;
      const bounds = container.getBoundingClientRect();
      if (active.top < bounds.top) container.scrollTop += active.top - bounds.top;
      else if (active.bottom > bounds.bottom) container.scrollTop += active.bottom - bounds.bottom;
    }
  }, [path, searching]);

  return (
    <>
      {hasWork(access) ? (
        <DashboardSearch
          size={onPick ? "regular" : "small"}
          className="shrink-0"
          placeholder="Find a page"
          aria-label="Find a dashboard page"
          value={query}
          onChange={(value) => {
            setQuery(value);
            if (list.current) list.current.scrollTop = 0;
          }}
          ref={search}
          onKeyDown={(event) => {
            if (!searching) return;
            const first = list.current?.querySelector<HTMLAnchorElement>("a[href]");
            if (event.key === "Enter") first?.click();
            if (event.key === "ArrowDown") {
              event.preventDefault();
              first?.focus();
            }
          }}
        />
      ) : null}
      <div
        ref={list}
        className="scroll-quiet min-h-0 min-w-0 overflow-x-hidden overflow-y-auto overscroll-contain"
      >
        {searching ? (
          <VStack spacing="xs">
            <Text font="caption" className="px-sm" role="status">
              {pages.length ? plural(pages.length, "page", "pages") : "No pages found"}
            </Text>
            {pages.map(({ tab, page }, index) => {
              const Glyph = tab ? GLYPH[tab.glyph] : OverviewGlyph;
              const section = tab?.title ?? OVERVIEW.title;
              return (
                <SidebarLink
                  key={page.id}
                  href={page.href}
                  current={tab ? page.id === current?.id : page.href === path.replace(/\/$/, "")}
                  onKeyDown={(event) => {
                    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
                    if (event.key === "Escape") {
                      event.preventDefault();
                      event.stopPropagation();
                      setQuery("");
                      search.current?.focus();
                      return;
                    }
                    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
                    event.preventDefault();
                    const links = list.current?.querySelectorAll<HTMLAnchorElement>("a[href]");
                    if (event.key === "ArrowUp" && index === 0) search.current?.focus();
                    else links?.[index + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
                  }}
                  className="min-h-hit"
                  leading={<Glyph aria-hidden />}
                  onClick={reset}
                >
                  {page.title}
                  {page.title !== section ? (
                    <Text as="span" font="caption" color="secondary" className="block truncate">
                      {section}
                    </Text>
                  ) : null}
                </SidebarLink>
              );
            })}
          </VStack>
        ) : (
          children
        )}
      </div>
    </>
  );
}
