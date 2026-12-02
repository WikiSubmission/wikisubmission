"use client";

import { usePathname, useRouter } from "next/navigation";
import { type MouseEvent, type ReactNode, useEffect, useState, useTransition } from "react";
import type { Tool } from "../../../lib/dashboard/tools";
import { SheetFrame } from "./sheet-frame";
import { useRecordCrumb } from "./tool-panel";

/**
 * A tool's base with its records in one sheet over it: at the tool's address the base shows; at
 * a record's, the record rises over it in the page sheet, and the base waits beneath as it was.
 * A page within a record (a source's document) changes the page in the sheet, with a back button
 * to the record. A press on a link into one of this tool's records raises the sheet at once,
 * before the record arrives, with the star at its center. Lowering the sheet returns to the base.
 * `views` are addresses within the tool that are the base in another view (Physical's Contacts
 * and Addresses), not records: they raise no sheet, and lowering one returns to the view it rose
 * over.
 */
export function RecordSheet({
  tool,
  base,
  baseHref,
  views = [],
  children,
}: {
  tool: Tool;
  base: ReactNode;
  baseHref?: string;
  views?: readonly string[];
  children: ReactNode;
}) {
  const path = usePathname();
  const view = useBaseView(tool.href, views);
  const router = useRouter();
  const crumb = useRecordCrumb();
  const [pending, start] = useTransition();
  // Where a press is going, so the sheet rises before the record's page arrives.
  const [going, setGoing] = useState<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on every change of address
  useEffect(() => setGoing(null), [path]);
  const inside = (href: string) => href.startsWith(`${tool.href}/`) && !views.includes(href);
  const at = (pending && going) || path;

  const follow = (event: MouseEvent) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const link = (event.target as Element).closest("a");
    if (!link || link.target || link.hasAttribute("download")) return;
    const url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin || !inside(url.pathname)) return;
    event.preventDefault();
    setGoing(url.pathname);
    start(() => router.push(`${url.pathname}${url.search}${url.hash}`, { scroll: false }));
  };

  return (
    <div className="flex flex-1 flex-col" onClickCapture={follow}>
      <SheetFrame
        baseHref={baseHref ?? view}
        base={base}
        open={inside(at)}
        busy={pending}
        onNamed={crumb}
        trail={(named) => ({
          title: named?.title ?? tool.title,
          caption: named?.caption,
          back: named?.back,
        })}
      >
        {inside(path) ? children : null}
      </SheetFrame>
    </div>
  );
}

/**
 * The base view a tool shows: the address itself where it is the tool's or one of its `views`,
 * else the last of those the reader was on, so a record's sheet rises over the view it came from.
 */
export function useBaseView(toolHref: string, views: readonly string[]): string {
  const path = usePathname();
  const here = path === toolHref || views.includes(path) ? path : null;
  const [last, setLast] = useState(here ?? toolHref);
  useEffect(() => {
    if (here) setLast(here);
  }, [here]);
  return here ?? last;
}
