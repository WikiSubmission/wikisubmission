"use client";

import {
  Artwork,
  Button,
  ButtonLink,
  focusRing,
  HeartGlyph,
  MusicGlyph,
  PauseGlyph,
  PlayGlyph,
  Rail,
  Shelf,
  ShuffleGlyph,
  Text,
} from "@ws/ui";
import { DayCover } from "../../components/day-cover";
import { useMusic } from "../../components/music/music";
import { creditLine, FAVORITES_HREF, type Playable } from "../../lib/music";
import type { Track } from "../../lib/music/catalog";

/**
 * The head of a Music page, as the Quran's front opens: the featured tracks as a row of cards that
 * swipes, the cards close together, each its artwork filling the card in the frame the day's card
 * stands in (`DayCover`), or, without artwork, its tone unshaded with a note at its top trailing
 * corner; Featured in a clear capsule, the title and who it is by; the card itself plays the featured
 * tracks on from it, or pauses the one playing. Beneath, the ways
 * in that need no choosing, in glass: Favorites, on all of Music, and Shuffle, every track in an
 * order of chance. The app's Music tab opens the same (`MusicHead`).
 */
export function MusicHead({
  featured,
  tracks,
  favorites = false,
}: {
  featured: ReadonlyArray<Track>;
  tracks: ReadonlyArray<Playable>;
  /** Whether Favorites stands: all of Music's page, not a genre's. */
  favorites?: boolean;
}) {
  const music = useMusic();
  const shuffle = () => {
    const first = tracks[Math.floor(Math.random() * tracks.length)];
    if (music && first) music.play(first, tracks, { shuffle: true });
  };
  return (
    <div className="flex flex-col gap-md">
      {featured.length ? (
        <Shelf label="Featured" size="extraLarge" close>
          {featured.map((t) => (
            <FeaturedCard key={t.id} track={t} list={featured} />
          ))}
        </Shelf>
      ) : null}
      <Rail className="gap-sm">
        {favorites ? (
          <ButtonLink variant="glass" href={FAVORITES_HREF} className="shrink-0">
            <HeartGlyph aria-hidden />
            Favorites
          </ButtonLink>
        ) : null}
        {tracks.length > 1 ? (
          <Button variant="glass" className="shrink-0" onClick={shuffle}>
            <ShuffleGlyph aria-hidden />
            Shuffle
          </Button>
        ) : null}
      </Rail>
    </div>
  );
}

/**
 * One featured track on its card. The card itself is the press, with no Play of its own: it plays
 * the featured tracks on from this one, or plays and pauses the one already playing, whose
 * capsule reads Playing while it plays.
 */
export function FeaturedCard({
  track,
  list,
  latest = false,
}: {
  latest?: boolean;
  track: Track;
  list: ReadonlyArray<Track>;
}) {
  const music = useMusic();
  const live = music?.current?.id === track.id;
  const playing = live && !music?.paused;
  return (
    <DayCover
      chapter={null}
      art={
        <Artwork src={track.artwork} seed={track.id} size="fill" glyph={false} className="h-full" />
      }
      size={latest ? "compact" : "fill"}
      sizes={latest ? "100vw" : "(min-width: 1280px) 595px, (min-width: 768px) 50vw, 83vw"} // tokens-allow: a responsive image hint for the browser, not a visual value
      label={track.title}
      shade={Boolean(track.artwork)}
      mark={
        latest ? (
          <span className="day-cover-pill bar-float">
            {playing ? <PauseGlyph aria-hidden /> : <PlayGlyph aria-hidden />}
          </span>
        ) : track.artwork ? null : (
          <MusicGlyph className="size-icon-lg" />
        )
      }
    >
      <div className="day-cover-eyebrow">
        <span className="day-cover-pill bar-float">
          <Text as="span" font="caption" weight="semibold" color="primary">
            {playing ? "Playing" : latest ? "Latest release" : "Featured"}
          </Text>
        </span>
      </div>
      <Text as="h3" font="title">
        {/* The title is the card's press; it covers the card. */}
        <button
          type="button"
          aria-label={`${playing ? "Pause" : "Play"} ${track.title}`}
          onClick={() => (live ? music?.toggle() : music?.play(track, list))}
          className={`day-cover-link text-start ${focusRing}`}
        >
          {track.title}
        </button>
      </Text>
      <Text font="subhead" color="secondary">
        {creditLine(track.artists)}
      </Text>
    </DayCover>
  );
}
