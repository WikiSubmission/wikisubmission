"use client";

import { SearchField, SidebarLink, Text, VStack } from "@ws/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { GLYPH } from "../../../lib/dashboard/glyphs";
import { findDashboardPages, hasWork, toolAt } from "../../../lib/dashboard/tools";
import { plural } from "../../../lib/format";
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
    else container.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
  }, [path, searching]);

  return (
    <>
      {hasWork(access) ? (
        <SearchField
          size={onPick ? "regular" : "small"}
          className="shrink-0"
          placeholder="Find a page"
          aria-label="Find a dashboard page"
          value={query}
          onChange={(value) => {
            setQuery(value);
            if (list.current) list.current.scrollTop = 0;
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Escape" && query) {
              event.preventDefault();
              event.stopPropagation();
              setQuery("");
            }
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
      <div ref={list} className="scroll-quiet min-h-0 overflow-y-auto overscroll-contain">
        {searching ? (
          <VStack spacing="xs">
            <Text font="caption" className="px-sm" role="status">
              {pages.length ? plural(pages.length, "page", "pages") : "No pages found"}
            </Text>
            {pages.map(({ tab, page }) => {
              const Glyph = GLYPH[tab.glyph];
              return (
                <SidebarLink
                  key={page.id}
                  href={page.href}
                  current={page.id === current?.id}
                  className="min-h-hit"
                  leading={<Glyph aria-hidden />}
                  onClick={reset}
                >
                  {page.title}
                  {page.title !== tab.title ? (
                    <Text as="span" font="caption" color="secondary" className="block truncate">
                      {tab.title}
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
