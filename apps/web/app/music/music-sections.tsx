import { ChevronGlyph, HStack, NavLink, Text, VStack } from "@ws/ui";
import type { ReactNode } from "react";
import { FeaturedShelf } from "../../components/music/featured-shelf";
import { ShelfChoice } from "../../components/shelf-choice";
import type { Artist, Track } from "../../lib/music/catalog";
import { ArtistShelf } from "./artist-shelf";
import { FavoritesSection } from "./favorites-section";
import { type GenreCount, GenreShelf } from "./genre-shelf";
import { PlayActions } from "./play-actions";
import { TrackList } from "./track-list";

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
              <ChevronGlyph color="tertiary" className="heading-chevron" aria-hidden />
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
 * A run of music as its page lays it out, as Apple Music's browse pages are: the featured tracks
 * as a row of artwork, its artists as a row of pictures, then its tracks as a list with Play and
 * Shuffle beside their heading. All of Music names its genres too: the featured and the genres
 * then share one row, chosen with chips, and the listener's favorites follow as a row of their own.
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
  return (
    <VStack spacing="xl">
      {featured.length && genres?.length ? (
        // One row for both, so the genres cost the page no height of their own.
        <section aria-label="Featured and genres">
          <ShelfChoice
            label="Featured and genres"
            shelves={[
              { id: "featured", label: "Featured", row: <FeaturedShelf tracks={featured} /> },
              { id: "genres", label: "Genres", row: <GenreShelf genres={genres} /> },
            ]}
          />
        </section>
      ) : featured.length ? (
        <MusicSection id="music-featured" title="Featured">
          <FeaturedShelf tracks={featured} />
        </MusicSection>
      ) : genres?.length ? (
        <MusicSection id="music-genres" title="Genres">
          <GenreShelf genres={genres} />
        </MusicSection>
      ) : null}
      {genres ? <FavoritesSection tracks={tracks} /> : null}
      {artists.length ? (
        <MusicSection id="music-artists" title="Artists">
          <ArtistShelf artists={artists} />
        </MusicSection>
      ) : null}
      <MusicSection id="music-tracks" title="Tracks" aside={<PlayActions tracks={tracks} />}>
        <TrackList tracks={tracks} label="Tracks" />
      </MusicSection>
    </VStack>
  );
}
