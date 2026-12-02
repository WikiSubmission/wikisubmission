"use client";

import { DockAccessory, DockProgress, DockStepper } from "@ws/reader";
import { Text } from "@ws/ui";
import { useCallback, useRef } from "react";
import { useReadThrough } from "../../lib/reader/read-through";

/**
 * Pages on the strip above the dock, as a sura steps between suras: a topic's statements, a
 * work's text read here. The page before and after as steps, and between them which page it is,
 * led by a ring of how far through this page the reader is: the page held is the block it stands
 * in, which the strip marks in place while the steps rise to the dock. The ring had counted the
 * pages, which the words beside it already say. The steps are links, so the reader's
 * frame keeps them in the sheet. Only where there is more than one page. A long work read by its
 * contents names its steps for the pages they open.
 */
export function DockPages({
  page,
  pages,
  previousHref,
  nextHref,
  previousLabel,
  nextLabel,
}: {
  page: number;
  pages: number;
  previousHref?: string | undefined;
  nextHref?: string | undefined;
  previousLabel?: string | undefined;
  nextLabel?: string | undefined;
}) {
  const mark = useRef<HTMLSpanElement>(null);
  const held = useCallback(() => mark.current?.parentElement, []);
  const progress = useReadThrough(held);
  if (pages < 2) return null;
  return (
    <>
      <span ref={mark} hidden />
      <DockAccessory>
        <DockStepper
          label="Pages"
          previousHref={previousHref}
          nextHref={nextHref}
          {...(previousHref ? { previousLabel: previousLabel ?? `Page ${page - 1}` } : {})}
          {...(nextHref ? { nextLabel: nextLabel ?? `Page ${page + 1}` } : {})}
        >
          <span className="inline-flex items-center gap-xs">
            <DockProgress
              progress={progress}
              label={`Page ${page} of ${pages}, ${Math.round(progress * 100)}% read`}
            />
            <Text as="span" font="label-sm" className="tabular-nums">
              Page {page} of {pages}
            </Text>
          </span>
        </DockStepper>
      </DockAccessory>
    </>
  );
}
