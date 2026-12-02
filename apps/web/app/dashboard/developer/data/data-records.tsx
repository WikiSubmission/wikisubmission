"use client";

import { Text, TextButton } from "@ws/ui";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { TRY_AGAIN } from "../../../../content/errors";
import { browserAuth } from "../../../../lib/auth/client";
import { toolById } from "../../../../lib/dashboard/tools";
import { RecordSheet } from "../../_frame/record-sheet";
import {
  CHAPTER_VIEWS,
  type ChapterChoice,
  chapterChoices,
  chapterLines,
  dataHref,
  type VerseLine,
} from "./reads";
import { VerseTable } from "./verse-table";

/**
 * The Quran's verses with one verse's sheet over them. At the tool's address or a sura's, the
 * route's page is the table; at a verse's, the sheet rises over its sura's table, read again in
 * the browser, and lowering it returns there.
 */
export function DataRecords({ children }: { children: ReactNode }) {
  const path = usePathname();
  const base = path === dataHref() || CHAPTER_VIEWS.includes(path);
  const chapter = Number(path.slice(dataHref().length + 1).split("/")[0]) || 1;
  return (
    <RecordSheet
      tool={toolById("data-quran")}
      views={CHAPTER_VIEWS}
      base={base ? children : <ChapterBase chapter={chapter} />}
    >
      {base ? null : children}
    </RecordSheet>
  );
}

/** A sura's table beneath a verse's sheet, read once in the browser, as the viewer. */
function ChapterBase({ chapter }: { chapter: number }) {
  const [read, setRead] = useState<{
    chapter: number;
    chapters: ChapterChoice[];
    lines: VerseLine[];
  } | null>(null);
  const [failed, setFailed] = useState(false);
  // Bumped by Try again, so the same sura is asked for once more.
  const [attempt, setAttempt] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new attempt is a trigger of its own
  useEffect(() => {
    let live = true;
    setFailed(false);
    const db = browserAuth();
    Promise.all([chapterChoices(db), chapterLines(db, chapter)])
      .then(([chapters, lines]) => live && setRead({ chapter, chapters, lines }))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [chapter, attempt]);
  return read?.chapter === chapter ? (
    <VerseTable chapter={chapter} chapters={read.chapters} lines={read.lines} />
  ) : failed ? (
    <Text font="subhead" color="secondary">
      The verses could not be read.{" "}
      <TextButton font="subhead" onClick={() => setAttempt((a) => a + 1)}>
        {TRY_AGAIN}
      </TextButton>
    </Text>
  ) : null;
}
