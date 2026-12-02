"use client";

import { useState } from "react";
import { FeaturedShelf } from "../../components/music/featured-shelf";
import { useMusic } from "../../components/music/music";
import { ShelfChoice } from "../../components/shelf-choice";
import type { Track } from "../../lib/music/catalog";

/** How many tracks a list of the row holds. */
const TRACKS = 12;

/**
 * The music row's lists, chosen with chips as the app's Explore chooses them: Featured, New (the
 * newest dozen) and Favorites, each offered where it holds a track. `tracks` is every
 * published track, the newest first, so the favorites can be found among them once they are known.
 */
export function MusicChoice({ tracks }: { tracks: readonly Track[] }) {
  const favorites = useMusic()?.favorites ?? null;
  const lists = [
    { id: "featured", label: "Featured", tracks: tracks.filter((t) => t.featured) },
    { id: "new", label: "New", tracks: tracks.slice(0, TRACKS) },
    {
      id: "favorites",
      label: "Favorites",
      // In the favorites' own order, the latest kept first.
      tracks: [...(favorites ?? [])].flatMap((id) => tracks.find((t) => t.id === id) ?? []),
    },
  ].filter((list) => list.tracks.length);
  // The chips are drawn anew only when a list goes, so they never stand on a list no longer
  // offered; a list that arrives (Favorites, once known) joins them and leaves the choice made.
  const offered = lists.map((list) => list.id).join(" ");
  const [was, setWas] = useState(offered);
  const [turn, setTurn] = useState(0);
  if (offered !== was) {
    setWas(offered);
    if (was.split(" ").some((id) => id && !offered.split(" ").includes(id))) setTurn((n) => n + 1);
  }
  return (
    <ShelfChoice
      key={turn}
      label="Music"
      shelves={lists.map((list) => ({
        id: list.id,
        label: list.label,
        row: <FeaturedShelf tracks={list.tracks.slice(0, TRACKS)} label={list.label} />,
      }))}
    />
  );
}
