import { EmptyState, Page, PageHeader } from "@ws/ui";
import type { ReactNode } from "react";
import { NOTHING_PUBLISHED } from "../../content/errors";
import { artistsIn, genres, type Track } from "../../lib/music/catalog";
import { MusicSections } from "./music-sections";

/**
 * All the music: the featured tracks, the listener's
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
  // The genres these tracks are in, in the contributors' order.
  const held = named.filter(({ id }) => list.some((t) => t.genre?.id === id));
  return (
    <Page
      header={<PageHeader title="Music" lede="Tracks from the community, free to hear." />}
      backdrop="echo"
    >
      {children}
      {list.length ? (
        <MusicSections
          featured={list.filter((s) => s.featured)}
          genres={held}
          artists={artists}
          tracks={list}
        />
      ) : (
        <EmptyState>{NOTHING_PUBLISHED}</EmptyState>
      )}
    </Page>
  );
}
