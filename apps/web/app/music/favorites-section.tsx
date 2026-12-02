"use client";

import { FeaturedShelf } from "../../components/music/featured-shelf";
import { useMusic } from "../../components/music/music";
import { FAVORITES_HREF } from "../../lib/music";
import type { Track } from "../../lib/music/catalog";
import { MusicSection } from "./music-sections";

/** How many favorites the row holds; the rest are on their page. */
const SHOWN = 12;

/**
 * The listener's favorites on Music's own page, the latest kept first, as a row of artwork under
 * a heading that is the way to all of them: the account's or a guest's, as the player knows them.
 * Nothing stands here until a track is kept.
 */
export function FavoritesSection({ tracks }: { tracks: ReadonlyArray<Track> }) {
  const music = useMusic();
  if (!music?.favorites?.size) return null;
  const byId = new Map(tracks.map((t) => [t.id, t]));
  const kept = [...music.favorites].flatMap((id) => byId.get(id) ?? []);
  if (!kept.length) return null;
  return (
    <MusicSection id="music-favorites" title="Favorites" href={FAVORITES_HREF}>
      <FeaturedShelf tracks={kept.slice(0, SHOWN)} label="Favorites" />
    </MusicSection>
  );
}
