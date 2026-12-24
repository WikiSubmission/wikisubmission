"use client";

import { Button, PauseGlyph, PlayGlyph } from "@ws/ui";
import { useMusic } from "../../../../components/music/music";
import type { Playable } from "../../../../lib/music";

/** A sound from Studio in the site's one player: whether it plays there, and the press that plays it. */
export function useHeard(sound: Playable, list: readonly Playable[]) {
  const music = useMusic();
  const live = music?.current?.id === sound.id;
  return {
    live,
    on: live && !music.paused,
    press: () => (live ? music.toggle() : music?.play(sound, list)),
  };
}

/**
 * Plays a file in the site's player, so it is heard on while its verses are read or another page is
 * opened, and goes on through its collection. The bar at the foot has its place and the rest.
 */
export function StudioListen({ sound, list }: { sound: Playable; list: readonly Playable[] }) {
  const { on, press } = useHeard(sound, list);
  return (
    <Button size="large" onClick={press}>
      {on ? <PauseGlyph aria-hidden /> : <PlayGlyph aria-hidden />}
      {on ? "Pause" : "Play"}
    </Button>
  );
}
