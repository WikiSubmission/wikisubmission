"use client";

import { Button, HStack, PlayGlyph, ShuffleGlyph } from "@ws/ui";
import { useMusic } from "../../components/music/music";
import type { Playable } from "../../lib/music";

/**
 * A list's two actions, as Apple Music sets them under a title: Play from the first track, the
 * one that leads, and Shuffle, the list in an order of chance. While one of its tracks is in the
 * player, Play steps aside: the mini player at the foot already pauses and resumes it.
 */
export function PlayActions({ tracks }: { tracks: ReadonlyArray<Playable> }) {
  const music = useMusic();
  const first = tracks[0];
  if (!music || !first) return null;
  const here = tracks.some((s) => s.id === music.current?.id);
  return (
    <HStack spacing="sm" wrap>
      {here ? null : (
        <Button variant="primary" onClick={() => music.play(first, tracks, { shuffle: false })}>
          <PlayGlyph aria-hidden />
          Play
        </Button>
      )}
      {tracks.length > 1 ? (
        <Button
          onClick={() =>
            music.play(tracks[Math.floor(Math.random() * tracks.length)] ?? first, tracks, {
              shuffle: true,
            })
          }
        >
          <ShuffleGlyph aria-hidden />
          Shuffle
        </Button>
      ) : null}
    </HStack>
  );
}
