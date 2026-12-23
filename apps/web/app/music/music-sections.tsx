import { Band, Bands, HStack, Text, VStack } from "@ws/ui";
import type { ReactNode } from "react";
import type { Artist, Track } from "../../lib/music/catalog";
import { ArtistShelf } from "./artist-shelf";
import { MusicHead } from "./featured-cards";
import { type GenreName, GenreShelf } from "./genre-shelf";
import { TrackList } from "./track-list";

/** A section of a Music page: its heading, anything at its trailing end, and what it holds. */
export function MusicSection({
  id,
  title,
  aside,
  children,
}: {
  id: string;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <VStack as="section" spacing="md" aria-labelledby={id}>
      <HStack spacing="sm" wrap className="justify-between">
        <Text as="h2" font="title" id={id}>
          {title}
        </Text>
        {aside}
      </HStack>
      {children}
    </VStack>
  );
}

/**
 * A run of music as its page lays it out: the head (`MusicHead`), the featured tracks as a row of
 * cards that swipes, then Favorites (on all of Music) and Shuffle in glass; the genres, on all of
 * Music, and the artists, a row each; and last, since it is as long as the page, every track as a
 * list, the newest first. The app's Music tab is set the same (`MusicHome`).
 */
export function MusicSections({
  featured,
  genres,
  artists,
  tracks,
}: {
  featured: Track[];
  /** All of Music's genres; a genre's own page names none. */
  genres?: GenreName[];
  artists: Artist[];
  tracks: Track[];
}) {
  // The page in alternating stripes, each section one, counted as they stand.
  const stripes = [
    <MusicHead key="head" featured={featured} tracks={tracks} favorites={genres !== undefined} />,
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
    <MusicSection key="tracks" id="music-tracks" title="Tracks">
      <TrackList tracks={tracks} label="Tracks" />
    </MusicSection>,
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
