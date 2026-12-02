"use client";

import { Artwork, MediaTile, Shelf } from "@ws/ui";
import { creditLine, type Playable } from "../../lib/music";
import { useMusic } from "./music";

/**
 * Tracks as a row of artwork (the featured, a listener's favorites), each a press that plays it,
 * and the row on from it; a press on the track in the player plays or pauses it, as a track
 * list's live row does. `label` names the row for a screen reader: the list it holds.
 */
export function FeaturedShelf({
  tracks,
  label = "Featured",
}: {
  tracks: ReadonlyArray<Playable>;
  label?: string;
}) {
  const music = useMusic();
  return (
    <Shelf label={label} size="large">
      {tracks.map((s) => {
        const live = music?.current?.id === s.id;
        return (
          <MediaTile
            key={s.id}
            artwork={<Artwork src={s.artwork} seed={s.id} size="fill" />}
            title={s.title}
            subtitle={creditLine(s.artists)}
            live={live}
            onClick={() => (live ? music?.toggle() : music?.play(s, tracks))}
          />
        );
      })}
    </Shelf>
  );
}
