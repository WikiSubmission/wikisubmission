import { EmptyState, Page, PageHeader } from "@ws/ui";
import type { ReactNode } from "react";
import { NOTHING_PUBLISHED } from "../../content/errors";
import { artistsIn, genres, type Track } from "../../lib/music/catalog";
import { MusicSearch } from "./music-search";
import { MusicSections } from "./music-sections";

/**
 * All the music: a field that finds tracks and artists, then the featured tracks, the listener's
 * favorites, the genres, the artists and every track, the newest first. Music's own page, and a track's address, which is this page
 * opened on that track.
 */
export async function MusicHome({ list, children }: { list: Track[]; children?: ReactNode }) {
  const [artists, named] = await Promise.all([
    artistsIn(list),
    genres().catch((error: unknown) => {
      console.warn(`music genres unavailable: ${String(error)}`);
      return [];
    }),
  ]);
  // Each genre in the contributors' order, with how many of these tracks it holds.
  const held = named.flatMap(({ id, slug, name }) => {
    const count = list.filter((t) => t.genre?.id === id).length;
    return count ? [{ id, slug, name, tracks: count }] : [];
  });
  return (
    <Page
      header={<PageHeader title="Music" lede="Tracks from the community, free to hear." />}
      backdrop="echo"
    >
      {children}
      {list.length ? (
        <MusicSearch artists={artists} tracks={list}>
          <MusicSections
            featured={list.filter((s) => s.featured)}
            genres={held}
            artists={artists}
            tracks={list}
          />
        </MusicSearch>
      ) : (
        <EmptyState>{NOTHING_PUBLISHED}</EmptyState>
      )}
    </Page>
  );
}
