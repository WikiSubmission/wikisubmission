"use client";

import { DockAccessory, DockMiniPlayer } from "@ws/reader";
import { Artwork } from "@ws/ui";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";
import { playableLine, SKIP_BACK, SKIP_FORWARD } from "../../lib/music";
import { useAddressSearch } from "../../lib/reader/overlay";
import { quranQuery } from "../../lib/reader/params";
import { useMusic, usePlayhead } from "./music";
import { NowPlaying } from "./now-playing";

/**
 * The track playing, above the dock, as Apple Music's mini player stands over its tab bar
 * (DockMiniPlayer): its artwork, title and artists, and play or pause and the track after; a
 * press on it opens the full player. Rendered wherever a dock stands, so it stays as the listener
 * moves around the site. It steps aside while a sheet is up (a verse, the chat, a search), in the
 * reader or over any page, so the sheet has the dock to itself; the music plays on.
 */
export function NowPlayingBar() {
  const music = useMusic();
  const address = useAddressSearch();
  const path = usePathname();
  // A sheet over the page, or a sura's page, whose own sheet holds the dock: the player steps aside.
  const covered =
    Boolean(quranQuery(new URLSearchParams(address)).open?.length) ||
    /^\/quran\/\d+(?:\/|$)/.test(path);
  const track = music?.current;
  if (!music || !track) return null;
  return (
    <>
      {covered ? null : (
        <DockAccessory>
          <Gliding
            artwork={<Artwork src={track.artwork} seed={track.id} size="small" />}
            title={track.title}
            subtitle={playableLine(track)}
            paused={music.paused}
            loading={music.loading}
            onOpen={() => music.expand(true)}
            onToggle={music.toggle}
            // A recording skips within itself, as the full player's own controls do.
            onPrevious={() => (track.work ? music.skip(-1) : music.step(-1))}
            onNext={() => (track.work ? music.skip(1) : music.step(1))}
            {...(track.work ? { previousLabel: SKIP_BACK, nextLabel: SKIP_FORWARD } : {})}
            onStop={music.stop}
          />
        </DockAccessory>
      )}
      {/* Apart from the accessory, which hides while the dock is open. */}
      <NowPlaying />
    </>
  );
}

/** The mini player, its hairline redrawn every frame on its own, so nothing around it is. */
function Gliding(props: Omit<ComponentProps<typeof DockMiniPlayer>, "progress">) {
  const head = usePlayhead();
  return <DockMiniPlayer {...props} progress={head.length ? head.time / head.length : 0} />;
}
