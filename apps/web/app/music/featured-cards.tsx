"use client";

import {
  Artwork,
  Button,
  ButtonLink,
  focusRing,
  HeartGlyph,
  LinkElement,
  PauseGlyph,
  PlayGlyph,
  Rail,
  Shelf,
  ShuffleGlyph,
  Text,
} from "@ws/ui";
import { DayCover } from "../../components/day-cover";
import { useMusic } from "../../components/music/music";
import { creditLine, FAVORITES_HREF, type Playable, trackHref } from "../../lib/music";
import type { Track } from "../../lib/music/catalog";

/**
 * The head of a Music page, as the Quran's front opens: the featured tracks as a row of cards that
 * swipes, each its artwork filling the card in the frame the day's card stands in (`DayCover`),
 * Featured in a clear capsule, the title (the way to the track) and who it is by, and Play at its
 * foot, which plays the featured tracks on from it, or pauses the one playing. Beneath, the ways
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
        <Shelf label="Featured" size="extraLarge">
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

/** One featured track on its card. */
function FeaturedCard({ track, list }: { track: Track; list: ReadonlyArray<Track> }) {
  const music = useMusic();
  const live = music?.current?.id === track.id;
  const playing = live && !music?.paused;
  return (
    <DayCover
      chapter={null}
      art={
        <Artwork src={track.artwork} seed={track.id} size="fill" glyph={false} className="h-full" />
      }
      size="fill"
      sizes="(min-width: 1280px) 595px, (min-width: 768px) 50vw, 83vw" // tokens-allow: a responsive image hint for the browser, not a visual value
      label={track.title}
    >
      <div className="day-cover-eyebrow">
        <span className="day-cover-pill bar-float">
          <Text as="span" font="caption" weight="semibold" color="primary">
            Featured
          </Text>
        </span>
      </div>
      <Text as="h3" font="title">
        {/* The title is the card's link; it covers the card, under Play at its foot. */}
        <LinkElement href={trackHref(track.slug)} className={`day-cover-link ${focusRing}`}>
          {track.title}
        </LinkElement>
      </Text>
      <Text font="subhead" color="secondary">
        {creditLine(track.artists)}
      </Text>
      <div className="day-cover-actions">
        <Button
          variant="primary"
          onClick={() => (live ? music?.toggle() : music?.play(track, list))}
        >
          {playing ? <PauseGlyph aria-hidden /> : <PlayGlyph aria-hidden />}
          {playing ? "Pause" : "Play"}
        </Button>
      </div>
    </DayCover>
  );
}
