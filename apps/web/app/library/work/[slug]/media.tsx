"use client";

import { Card, HStack, PlayButton, Text, VStack } from "@ws/ui";
import { useRef } from "react";
import { useMusic, VideoStage } from "../../../../components/music/music";
import type { Playable } from "../../../../lib/music";

/**
 * A recording hosted here, played in the site's one player, as the app's: so it plays on as the
 * reader moves around the site, the mini player and the lock screen drive it, and the full player
 * skips fifteen seconds and shows its transcript. An audio recording is a card with its play
 * button; a video, a stage at 16:9 that plays wherever it is pressed (its play button the one a keyboard reaches) until it plays, then its picture with the
 * system's controls and its transcript as captions, which keeps playing unseen once the page is
 * left. It starts where a citation points (`?t=`, or `#t=` as the older links wrote it), the first
 * press on it while it already plays going there.
 */
export function Recording({
  id,
  code,
  slug,
  title,
  credit,
  src,
  video,
  start,
}: {
  /** The work's id, which reads its transcript. */
  id: string;
  /** Its code, which its captions are addressed by. */
  code: string;
  slug: string;
  title: string;
  /** Who or what it is by, beneath its title in the players. */
  credit: string;
  src: string;
  video: boolean;
  start?: number | undefined;
}) {
  const music = useMusic();
  // The moment the address names, gone to once.
  const reached = useRef(false);
  if (!music) return null;
  const item: Playable = {
    id: `work:${id}`,
    slug,
    title,
    artists: [],
    artwork: null,
    src,
    duration: 0,
    lyrics: false,
    work: { id, code, slug, credit },
    video,
  };
  const live = music.current?.id === item.id;
  const playing = live && !music.paused;
  const press = () => {
    const hash = window.location.hash.match(/t=(\d+)/);
    const moment = reached.current ? undefined : hash ? Number(hash[1]) : start;
    reached.current = true;
    if (!live) return music.play(item, [item], moment ? { at: moment } : undefined);
    if (moment) {
      music.seek(moment);
      if (music.paused) music.toggle();
    } else music.toggle();
  };
  const button = (
    <PlayButton playing={playing} loading={live && music.loading} onClick={press} label={title} />
  );
  if (video)
    return live ? (
      <VideoStage controls />
    ) : (
      <Card className="relative flex aspect-video items-center justify-center">
        {/* The whole stage plays it, as a video's poster does; the button stays the one a
            keyboard or a screen reader reaches. */}
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={press}
          className="absolute inset-0 rounded-card"
        />
        <span className="relative">{button}</span>
      </Card>
    );
  return (
    <Card>
      <HStack spacing="md">
        {button}
        <VStack spacing="xs" className="min-w-0 flex-1">
          <Text font="label" color="primary">
            Recording
          </Text>
          <Text font="subhead" color={live ? "accent" : "tertiary"} className="truncate">
            {live ? (music.loading ? "Loading" : playing ? "Playing" : "Paused") : credit}
          </Text>
        </VStack>
      </HStack>
    </Card>
  );
}
