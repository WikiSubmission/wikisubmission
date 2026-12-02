"use client";

import { EmptyState, SearchField, VStack } from "@ws/ui";
import { type ReactNode, useState } from "react";
import type { Artist, Track } from "../../lib/music/catalog";
import { ArtistShelf } from "./artist-shelf";
import { MusicSection } from "./music-sections";
import { PlayActions } from "./play-actions";
import { TrackList } from "./track-list";

/** Accents and case set aside, so "sufi" finds Ṣūfī. */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * Music searched, as the app's Music searches: a field over the page that, once words are typed,
 * holds the artists named by them and the tracks whose title, artists or genre hold each word, in
 * place of the page's own sections, which stand again when the field is cleared.
 */
export function MusicSearch({
  artists,
  tracks,
  children,
}: {
  artists: Artist[];
  tracks: Track[];
  children: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const words = plain(query).split(/\s+/).filter(Boolean);
  const holds = (text: string) => words.every((w) => plain(text).includes(w));
  const foundArtists = words.length ? artists.filter((a) => holds(a.name)) : [];
  const foundTracks = words.length
    ? tracks.filter((t) =>
        holds([t.title, ...t.artists.map((a) => a.name), t.genre?.name ?? ""].join(" ")),
      )
    : [];
  return (
    <VStack spacing="xl">
      <VStack width="sheet" className="w-full">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Tracks and artists"
          aria-label="Search music"
        />
      </VStack>
      {!words.length ? (
        children
      ) : foundArtists.length || foundTracks.length ? (
        <VStack spacing="xl">
          {foundArtists.length ? (
            <MusicSection id="music-found-artists" title="Artists">
              <ArtistShelf artists={foundArtists} />
            </MusicSection>
          ) : null}
          {foundTracks.length ? (
            <MusicSection
              id="music-found-tracks"
              title="Tracks"
              aside={<PlayActions tracks={foundTracks} />}
            >
              <TrackList tracks={foundTracks} label="Tracks found" />
            </MusicSection>
          ) : null}
        </VStack>
      ) : (
        <EmptyState>No music matches.</EmptyState>
      )}
    </VStack>
  );
}
