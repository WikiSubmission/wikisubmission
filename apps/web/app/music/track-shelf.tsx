"use client";

import { Artwork, Pill, Shelf, TrackRow } from "@ws/ui";
import { useMusic } from "../../components/music/music";
import { TrackMenu } from "../../components/music/track-menu";
import { creditLine, isNew, NEW_LABEL, type Playable } from "../../lib/music";

/** How many rows a column of tracks holds: a long column, so a swipe moves through many. */
const ROWS = 6;

/**
 * Tracks as the Quran's front sets its appendices: compact rows, six to a column, filled a column
 * at a time and scrolling sideways freely, so every track is a few swipes away rather
 * than a long scroll. The columns are wide enough for a title on one line, so every row is one
 * height and the rows stand level across the columns. Each row is its artwork, its title (NEW
 * beside it for a week) and who it is by, and its menu; a press plays it and the list on from it,
 * and a press on the one playing plays or pauses it.
 */
export function TrackShelf({
  tracks,
  label,
}: {
  tracks: ReadonlyArray<Playable & { released: string | null }>;
  label: string;
}) {
  const music = useMusic();
  return (
    <Shelf label={label} size="extraLarge" rows={ROWS} flow="column">
      {tracks.map((s) => {
        const live = music?.current?.id === s.id;
        return (
          <TrackRow
            key={s.id}
            className="rounded-control"
            artwork={<Artwork src={s.artwork} seed={s.id} />}
            title={s.title}
            subtitle={creditLine(s.artists)}
            badge={
              isNew(s.released) ? (
                <Pill tone="accent" size="small">
                  {NEW_LABEL}
                </Pill>
              ) : null
            }
            live={live}
            onPlay={() => (live ? music?.toggle() : music?.play(s, tracks))}
            actions={<TrackMenu track={s} />}
          />
        );
      })}
    </Shelf>
  );
}
