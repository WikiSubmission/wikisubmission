"use client";

import { site } from "@ws/site";
import { HStack, Segmented, SegmentedItem, Shell, Spacer } from "@ws/ui";
import { usePathname } from "next/navigation";
import { BarTrail } from "../../components/bar-trail";
import { PageSearch } from "../../components/page-search";
import { artistHref, FAVORITES_HREF, genreHref, TRACKS_HREF } from "../../lib/music";
import type { SearchSuggestion } from "../../lib/search/types";

/** What Music's search looks through and its bar names: the artists, the genres and the tracks. */
export interface MusicEntries {
  artists: Array<{ slug: string; name: string }>;
  genres: Array<{ slug: string; name: string }>;
  tracks: Array<{ href: string; title: string; by: string; genre: string }>;
}

const VIEWS = [
  { href: site.music, label: "All" },
  { href: TRACKS_HREF, label: "Tracks" },
  { href: FAVORITES_HREF, label: "Favorites" },
];
const MOST = { artists: 4, tracks: 8 };

/** Accents and case set aside, so "sufi" finds Ṣūfī. */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The artists named by the words and the tracks whose title, artists or genre hold each of them; with no words, the first artists. */
export function matchMusic(entries: MusicEntries, query: string): SearchSuggestion[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const holds = (text: string) => words.every((w) => plain(text).includes(w));
  const artists = entries.artists.filter((a) => holds(a.name)).slice(0, MOST.artists);
  const tracks = words.length
    ? entries.tracks.filter((t) => holds(`${t.title} ${t.by} ${t.genre}`)).slice(0, MOST.tracks)
    : [];
  return [
    ...artists.map((a) => ({
      id: `artist-${a.slug}`,
      label: a.name,
      meta: "Artist",
      kind: "artist" as const,
      href: artistHref(a.slug),
    })),
    ...tracks.map((t) => ({
      id: t.href,
      label: t.title,
      meta: t.by,
      kind: "track" as const,
      href: t.href,
    })),
  ];
}

/**
 * Music's bar, beneath the navbar on every Music page, as the Library's stands over its own: all of
 * it, every track and the favorites as one choice, or, on a genre or an artist, the way down to it.
 * Music's search ends it.
 */
export function MusicBar({ entries }: { entries: MusicEntries }) {
  const path = usePathname();
  const here =
    entries.genres.find((g) => genreHref(g.slug) === path) ??
    entries.artists.find((a) => artistHref(a.slug) === path);
  return (
    <div className="bar-glass sticky top-hit z-subbar">
      <Shell>
        <HStack as="nav" aria-label="Music" className="h-hit min-w-0">
          {here ? (
            <BarTrail steps={[{ label: "Music", href: site.music }, { label: here.name }]} />
          ) : (
            <>
              <Segmented aria-label="Music">
                {VIEWS.map((v) => (
                  <SegmentedItem
                    key={v.href}
                    href={v.href}
                    // A track's address is Music itself, opened on that track.
                    selected={v.href === (VIEWS.find((o) => o.href === path)?.href ?? site.music)}
                  >
                    {v.label}
                  </SegmentedItem>
                ))}
              </Segmented>
              <Spacer />
            </>
          )}
          <PageSearch
            label="Search music"
            search={{
              own: {
                placeholder: "Tracks and artists",
                suggest: (query) => matchMusic(entries, query),
                empty: "No music matches.",
              },
            }}
          />
        </HStack>
      </Shell>
    </div>
  );
}
