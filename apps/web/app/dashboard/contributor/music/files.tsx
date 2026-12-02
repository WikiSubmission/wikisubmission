"use client";

import {
  Artwork,
  Avatar,
  clock,
  Fact,
  Facts,
  GlyphButton,
  HStack,
  PauseGlyph,
  PlayGlyph,
  Text,
} from "@ws/ui";
import { useRef, useState } from "react";
import { PICTURE_TYPES, TRACK_TYPES } from "../../../../lib/music";
import { setArtistPicture, setTrackCover, setTrackFile } from "./actions";
import { recordingLength, UploadFile } from "./upload-file";

/**
 * A track's recording: a row in the sheet's own facts with how far it has played of its length and
 * a play glyph, rather than the browser's own player, then the way to add or replace it.
 */
export function TrackFile({
  id,
  src,
  duration,
}: {
  id: string;
  src: string | null;
  duration: number | null;
}) {
  return (
    <UploadFile<number>
      folder={`tracks/${id}`}
      types={TRACK_TYPES}
      kind="recording"
      has={Boolean(src)}
      read={recordingLength}
      save={(path, seconds) => setTrackFile(id, path, seconds)}
    >
      {src ? <Listen src={src} duration={duration} /> : null}
    </UploadFile>
  );
}

/** An artist's picture, or their first letter where there is none, and the way to change it. */
export function ArtistPicture({ id, name, src }: { id: string; name: string; src: string | null }) {
  return (
    <UploadFile
      folder={`artists/${id}`}
      types={PICTURE_TYPES}
      kind="picture"
      has={Boolean(src)}
      save={(path) => setArtistPicture(id, path)}
      remove={() => setArtistPicture(id, "")}
    >
      <Avatar name={name} src={src} size="extraLarge" />
    </UploadFile>
  );
}

/**
 * A track's cover: its own, or the stand-in its artwork shows without one (its first artist's
 * picture, or a note on its tone), and the way to change it.
 */
export function TrackCover({ id, src }: { id: string; src: string | null }) {
  return (
    <UploadFile
      folder={`tracks/${id}`}
      types={PICTURE_TYPES}
      kind="cover"
      has={Boolean(src)}
      save={(path) => setTrackCover(id, path)}
      remove={() => setTrackCover(id, "")}
    >
      <Artwork src={src} seed={id} size="fill" className="w-figure-section" />
    </UploadFile>
  );
}

/** The recording in, as a fact: its time played of its length, and play or pause. */
function Listen({ src, duration }: { src: string; duration: number | null }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const toggle = () => {
    const el = audio.current;
    if (!el) return;
    if (el.paused) void el.play().catch(() => setPlaying(false));
    else el.pause();
  };
  return (
    <Facts label="Recording">
      <Fact name="Recording" detail={null}>
        <HStack spacing="sm">
          <Text as="span" font="subhead" color="secondary" className="tabular-nums">
            {at > 0 ? `${clock(at)} of ${clock(duration)}` : clock(duration)}
          </Text>
          <GlyphButton aria-label={playing ? "Pause" : "Play"} onClick={toggle}>
            {playing ? <PauseGlyph /> : <PlayGlyph />}
          </GlyphButton>
        </HStack>
        {/* biome-ignore lint/a11y/useMediaCaption: a track, its words on the sheet beside it */}
        <audio
          ref={audio}
          preload="none"
          src={src}
          hidden
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            setAt(0);
          }}
          onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
        />
      </Fact>
    </Facts>
  );
}
