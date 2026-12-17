import type { ReactNode } from "react";
import { TrackInAddress } from "../../components/music/track-in-address";
import { trackHref } from "../../lib/music";
import { artistsIn, genres, tracks } from "../../lib/music/catalog";
import { MusicBar, type MusicEntries } from "./music-bar";

/** What the bar names and finds. A read that fails leaves the bar with nothing to find, not the page. */
async function musicEntries(): Promise<MusicEntries> {
  try {
    const list = await tracks();
    const [artists, named] = await Promise.all([artistsIn(list), genres()]);
    return {
      artists: artists.map(({ slug, name }) => ({ slug, name })),
      genres: named.map(({ slug, name }) => ({ slug, name })),
      tracks: list.map((t) => ({
        href: trackHref(t.slug),
        title: t.title,
        by: t.artists.map((a) => a.name).join(", "),
        genre: t.genre?.name ?? "",
      })),
    };
  } catch (error) {
    console.warn(`music search unavailable: ${String(error)}`);
    return { artists: [], genres: [], tracks: [] };
  }
}

/** Every Music page under one bar, the track playing in its address. */
export default async function MusicLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <TrackInAddress />
      <MusicBar entries={await musicEntries()} />
      {children}
    </>
  );
}
