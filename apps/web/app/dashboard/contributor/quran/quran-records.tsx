"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { toolById } from "../../../../lib/dashboard/tools";
import { RecordSheet } from "../../_frame/record-sheet";

/** Each tool's table beneath the sheet a row opens: a language's, or a recitation's. */
export function QuranRecords({
  languages,
  recitations,
  children,
}: {
  languages: ReactNode;
  recitations: ReactNode;
  children: ReactNode;
}) {
  const path = usePathname();
  const recited = toolById("quran-recitations");
  const tool = path.startsWith(recited.href) ? recited : toolById("quran-translations");
  return (
    <RecordSheet tool={tool} base={tool === recited ? recitations : languages}>
      {children}
    </RecordSheet>
  );
}
