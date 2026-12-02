"use client";

import { PageSheetActions, PageSheetButton } from "@ws/reader";
import { HistoryGlyph } from "@ws/ui";
import { useRouter } from "next/navigation";

/**
 * The way to a record's changes from its sheet's bar: a clock that opens them as a page within
 * the sheet, with back to the record, since the list runs long and the record's own page should
 * not. Shown to those who may change the record, as the changes are.
 */
export function ChangesAction({ href }: { href: string }) {
  const router = useRouter();
  return (
    <PageSheetActions>
      <PageSheetButton aria-label="Changes" title="Changes" onClick={() => router.push(href)}>
        <HistoryGlyph />
      </PageSheetButton>
    </PageSheetActions>
  );
}
