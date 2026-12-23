"use client";

import { Artwork, clock, List, Pill, TrackRow } from "@ws/ui";
import { useMusic } from "../../components/music/music";
import { TrackMenu } from "../../components/music/track-menu";
import { creditLine, isNew, NEW_LABEL, type Playable } from "../../lib/music";

/**
 * Tracks as Apple Music lists them: each row its artwork, its title (NEW beside it for a week from
 * its release) with its artists beneath (or,
 * on an artist's own page, the year it came out and whoever else it is by), and its length; a
 * press plays it, and the list on from it. The track in the player is the live row, and a press on
 * it plays or pauses.
 */
export function TrackList({
  tracks,
  label,
  artist,
}: {
  tracks: ReadonlyArray<Playable & { released: string | null }>;
  label: string;
  /** The artist whose page it is, by slug: the rows name the others alone. */
  artist?: string;
}) {
  const line = (s: Playable & { released: string | null }) => {
    if (!artist) return creditLine(s.artists);
    const others = s.artists.filter((a) => a.slug !== artist);
    return [s.released?.slice(0, 4), others.length ? `with ${creditLine(others)}` : null]
      .filter(Boolean)
      .join(" · ");
  };
  const music = useMusic();
  return (
    <List as="ol" aria-label={label}>
      {tracks.map((s) => {
        const live = music?.current?.id === s.id;
        return (
          <li key={s.id} data-track={s.slug}>
            <TrackRow
              artwork={<Artwork src={s.artwork} seed={s.id} />}
              title={s.title}
              subtitle={line(s)}
              badge={
                isNew(s.released) ? (
                  <Pill tone="accent" size="small">
                    {NEW_LABEL}
                  </Pill>
                ) : null
              }
              trailing={clock(s.duration)}
              live={live}
              onPlay={() => (live ? music?.toggle() : music?.play(s, tracks))}
              actions={<TrackMenu track={s} />}
            />
          </li>
        );
      })}
    </List>
  );
}
