"use client";

import { HeartGlyph, PlayerToggle } from "@ws/ui";
import { useMusic } from "./music";

/**
 * A track kept as a favorite, or not: a heart, filled and in the accent once kept. A guest's is
 * kept in this browser until they sign in. The player says the change once it is written.
 */
export function Favorite({ id, title }: { id: string; title: string }) {
  const music = useMusic();
  if (!music) return null;
  const on = music.favorites?.has(id) ?? false;
  return (
    <PlayerToggle
      label={on ? `Remove ${title} from favorites` : `Add ${title} to favorites`}
      pressed={on}
      disabled={music.favorites === null}
      onClick={() => music.setFavorite(id, !on)}
    >
      <HeartGlyph filled={on} />
    </PlayerToggle>
  );
}
