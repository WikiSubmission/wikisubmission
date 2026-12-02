"use client";

import { useEffect, useRef } from "react";
import type { Playable } from "../../lib/music";
import { keptTrack } from "../../lib/music/store";
import { useMusic } from "./music";

/** The mark a track's address leaves on its history entry once it has opened the track. */
const OPENED = "wsTrackOpened";

/**
 * A track's address arrived at: the track in the player, with the list it is in as what plays after
 * it, the full player open over the page, and its row in the list brought into view beneath. A
 * browser that will not play before a press leaves it paused, one tap away. The track the last
 * visit left in the player comes back where it was rather than from the start, and a track already
 * playing is left as it is. The address opens its track once: its history entry keeps a mark, so
 * Back to it brings the row into view and leaves whatever the player holds since as it is.
 */
export function OpenTrack({ track, list }: { track: Playable; list: ReadonlyArray<Playable> }) {
  const music = useMusic();
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !music) return;
    done.current = true;
    const row = document.querySelector(`[data-track="${CSS.escape(track.slug)}"]`);
    row?.scrollIntoView({ block: "center" });
    const state = window.history.state as Record<string, unknown> | null;
    if (state?.[OPENED] && music.current) return;
    // The router's own state is kept as it is, the mark beside it.
    window.history.replaceState({ ...state, [OPENED]: true }, "");
    if (music.current?.slug === track.slug) return;
    if (keptTrack() !== track.slug) music.play(track, list.length ? list : [track]);
    music.expand(true);
  }, [music, track, list]);
  return null;
}
