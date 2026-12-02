"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { toolById } from "../../../../lib/dashboard/tools";
import { RecordSheet } from "../../_frame/record-sheet";

/** Each tool's table beneath the sheet a row opens: a track's, an artist's or a genre's. */
export function MusicRecords({
  tracks,
  artists,
  genres,
  children,
}: {
  tracks: ReactNode;
  artists: ReactNode;
  genres: ReactNode;
  children: ReactNode;
}) {
  const path = usePathname();
  const artistTool = toolById("music-artists");
  const genreTool = toolById("music-genres");
  const [tool, base] = path.startsWith(artistTool.href)
    ? [artistTool, artists]
    : path.startsWith(genreTool.href)
      ? [genreTool, genres]
      : [toolById("music-tracks"), tracks];
  return (
    <RecordSheet tool={tool} base={base}>
      {children}
    </RecordSheet>
  );
}
