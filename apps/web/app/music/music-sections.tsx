import { Band, Bands, ChevronGlyph, HStack, NavLink, Text, VStack } from "@ws/ui";
import type { ReactNode } from "react";
import { TRACKS_HREF } from "../../lib/music";
import type { Artist, Track } from "../../lib/music/catalog";
import { ArtistShelf } from "./artist-shelf";
import { MusicHead } from "./featured-cards";
import { type GenreCount, GenreShelf } from "./genre-shelf";
import { TrackShelf } from "./track-shelf";

/**
 * A section of a Music page: its heading, anything at its trailing end, and what it holds. Where
 * the section leads to more (`href`), the heading itself is the way, a chevron after it.
 */
export function MusicSection({
  id,
  title,
  href,
  aside,
  children,
}: {
  id: string;
  title: string;
  href?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <VStack as="section" spacing="md" aria-labelledby={id}>
      <HStack spacing="sm" wrap className="justify-between">
        <Text as="h2" font="title" id={id}>
          {href ? (
            <NavLink
              href={href}
              font="title"
              color="primary"
              className="inline-flex items-baseline gap-xs rounded-control"
            >
              {title}
              <ChevronGlyph color="secondary" className="heading-chevron" aria-hidden />
            </NavLink>
          ) : (
            title
          )}
        </Text>
        {aside}
      </HStack>
      {children}
    </VStack>
  );
}

/**
 * A run of music as its page lays it out, as the Quran's front is: the head (`MusicHead`), the
 * featured tracks as a row of cards that swipes, then Favorites (on all of Music) and Shuffle in
 * glass; then the tracks, the newest first, as compact rows four to a column that scroll sideways
 * (`TrackShelf`), as the front sets its suras; the genres the same way, on all of Music; and the
 * artists as a row of their pictures. The app's Music tab is set the same (`MusicHome`).
 */
export function MusicSections({
  featured,
  genres,
  artists,
  tracks,
}: {
  featured: Track[];
  /** All of Music's genres; a genre's own page names none. */
  genres?: GenreCount[];
  artists: Artist[];
  tracks: Track[];
}) {
  // The page in alternating stripes, each section one, counted as they stand.
  const stripes = [
    <MusicHead key="head" featured={featured} tracks={tracks} favorites={genres !== undefined} />,
    // On all of Music, the heading is the way to every track as a list; a genre's page holds its
    // own tracks whole in the shelf.
    <MusicSection
      key="tracks"
      id="music-tracks"
      title="Tracks"
      {...(genres !== undefined ? { href: TRACKS_HREF } : {})}
    >
      <TrackShelf tracks={tracks} label="Tracks" />
    </MusicSection>,
    genres?.length ? (
      <MusicSection key="genres" id="music-genres" title="Genres">
        <GenreShelf genres={genres} />
      </MusicSection>
    ) : null,
    artists.length ? (
      <MusicSection key="artists" id="music-artists" title="Artists">
        <ArtistShelf artists={artists} />
      </MusicSection>
    ) : null,
  ].filter((stripe) => stripe !== null);
  return (
    <Bands>
      {stripes.map((stripe, index) => (
        <Band key={stripe.key} index={index}>
          {stripe}
        </Band>
      ))}
    </Bands>
  );
}
